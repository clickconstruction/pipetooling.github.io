import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BILL_TO_PARTIES,
  COMPANY_OWNER_USER_ID_KEY,
  JOB_KINDS,
  JOB_OWNER_OVERRIDE_DEFAULT_KEY,
  JOB_STATUSES,
  JOB_VERBS,
  STATUS_WORDS,
  UPDATE_COLUMNS,
  customerContact,
  isJobVerb,
  jobAppliedWords,
  jobInput,
  jobMasterUser,
  jobShortLabel,
  jobUpdateAppliedWords,
  jobUpdateDryRun,
  jobUpdateInput,
  guardedNumbers,
  landedSame,
  lineNameOf,
  linesTotalDollars,
  NEXT_NUMBER_RPC,
  newJobDryRun,
  newJobRow,
  numberJumpRefusal,
  PRIOR_NUMBERS_MAX,
  priceLinePlan,
  priceLineRow,
  priorNumberBare,
  priorNumberOf,
  priorNumbersPlan,
  readJobUpdateWorld,
  readNewJobWorld,
  readNextNumber,
  statusSteps,
  usd,
  type JobLineRow,
  type JobReads,
  type JobRow,
  type JobUpdatePayload,
  type NewJobPayload,
  type NewJobWorld,
} from '../../../supabase/functions/_shared/devMcpJobs'
import { WRITE_VERBS, alreadyApplied, isWriteVerb, planHash, planReply, planVerbFor, writeRpcBody } from '../../../supabase/functions/_shared/devMcpWrites'
import { JOB_KINDS as APP_JOB_KINDS } from '../jobs/jobKind'
import { COMPANY_OWNER_USER_ID_KEY as APP_COMPANY_KEY } from '../companyOwner'
import { chooseJobOwnerFromOverrideRows, JOB_OWNER_OVERRIDE_DEFAULT_KEY as APP_DEFAULT_KEY } from '../resolveEffectiveJobMasterUserId'
import { titleCaseAddress } from '../addressTitleCase'
import { parsePriorNumber, priorNumberEntry } from '../jobs/priorNumbers'
import { priorNumbersAfter } from '../../../supabase/functions/_shared/devMcpJobCombine'
import { CATALOG_RPCS, CATALOG_TABLES } from '../../../supabase/functions/dev-mcp/catalog'
import { fixtureInsertRows } from '../jobs/jobFormAutosaveSlices'
import { jobFormRevenueDollars } from '../jobs/jobFormMoneyTotals'
import { revenueDollarsFromFixtures } from '../revenueFromJobFixtures'

const SERVER = readFileSync('supabase/functions/dev-mcp/index.ts', 'utf8')
const README = readFileSync('docs/dev-mcp/README.md', 'utf8')
const FORM = readFileSync('src/components/jobs/JobFormModal.tsx', 'utf8')

const CUSTOMER = 'aaaaaaaa-1111-4111-8111-111111111111'
const GC = 'aaaaaaaa-2222-4222-8222-222222222222'
const SERVICE = 'bbbbbbbb-1111-4111-8111-111111111111'
const SITE = 'cccccccc-1111-4111-8111-111111111111'
const PROJECT = 'dddddddd-1111-4111-8111-111111111111'
const BID = 'eeeeeeee-1111-4111-8111-111111111111'
const DEV = 'ffffffff-1111-4111-8111-111111111111'
const OWNER = 'ffffffff-2222-4222-8222-222222222222'
const HASH = 'a'.repeat(64)
const ME = { userId: DEV, name: 'Dev One' }

const JOB = { job_name: ' ZZ TEST seat walk ', job_address: '123 main st, austin tx 78701', customer_id: CUSTOMER, service_type_id: SERVICE, revenue: 1, kind: 'service' }

const world = (over: Partial<NewJobWorld> = {}): NewJobWorld => ({
  me: ME,
  customer: { id: CUSTOMER, name: 'ZZ Test Customer', customer_type: 'residential', contact_info: { email: 'zz@example.com', phone: '5125550100' } },
  gcCustomer: null,
  serviceType: { id: SERVICE, name: 'Plumbing' },
  development: null,
  project: null,
  bid: null,
  settings: [{ key: COMPANY_OWNER_USER_ID_KEY, value_text: OWNER }],
  sameName: [],
  ...over,
})

const p = (over: Partial<Record<string, unknown>> = {}): NewJobPayload => {
  const built = jobInput('plan_job', { job: { ...JOB, ...over } })
  if (!built.ok) throw new Error(built.error)
  return built.p
}

describe('devMcpJobs — the verbs on the allowlist', () => {
  it('are two write verbs with no RPC, plan before apply, and the server names both', () => {
    expect(JOB_VERBS).toEqual(['plan_job', 'apply_job', 'plan_job_update', 'apply_job_update'])
    for (const v of JOB_VERBS) {
      expect(isJobVerb(v)).toBe(true)
      expect(isWriteVerb(v)).toBe(true)
      expect(WRITE_VERBS[v].rpc).toBeNull()
      expect(SERVER).toContain(`case '${v}':`)
      expect(SERVER).toContain(`name: '${v}',`)
    }
    expect(planVerbFor('apply_job')).toBe('plan_job')
    expect(planVerbFor('apply_job_update')).toBe('plan_job_update')
    expect(isJobVerb('plan_bid')).toBe(false)
    expect(SERVER).toContain('Writes are one hundred and sixty-two verbs and nothing else:')
    expect(README).toContain('`plan_job(job)` · `apply_job(job, plan_hash)`')
    expect(README).toContain('`plan_job_update(update)` · `apply_job_update(update, plan_hash)`')
  })
  it('holds the kinds and the owner keys to the app’s own', () => {
    expect([...JOB_KINDS]).toEqual([...APP_JOB_KINDS])
    expect(COMPANY_OWNER_USER_ID_KEY).toBe(APP_COMPANY_KEY)
    expect(JOB_OWNER_OVERRIDE_DEFAULT_KEY).toBe(APP_DEFAULT_KEY)
    expect([...BILL_TO_PARTIES]).toEqual(['customer', 'gc'])
  })
})

describe('jobInput — the shape', () => {
  it('trims the words, lowers the ids, rounds the price, and carries only what was given', () => {
    const built = writeRpcBody('plan_job', { job: { ...JOB, customer_id: CUSTOMER.toUpperCase(), revenue: 1.239, hcp_number: ' 4411 ' } })
    expect(built).toMatchObject({ ok: true, rpc: null, step: 'plan', target: 'ZZ TEST seat walk', body: { p: { action: 'create', job_name: 'ZZ TEST seat walk', job_address: '123 main st, austin tx 78701', customer_id: CUSTOMER, service_type_id: SERVICE, revenue: 1.24, hcp_number: '4411', kind: 'service' } } })
    const built2 = built as Extract<ReturnType<typeof writeRpcBody>, { ok: true }>
    const pp = built2.body.p as NewJobPayload
    expect(pp).not.toHaveProperty('click_number')
    expect(pp).not.toHaveProperty('development_id')
    expect(pp).not.toHaveProperty('allow_duplicate_name')
    expect(jobInput('plan_job', { job: { ...JOB, revenue: '12.50' } })).toMatchObject({ ok: true, p: { revenue: 12.5 } })
    expect(jobInput('plan_job', { job: { ...JOB, allow_duplicate_name: true, bill_to_party: 'gc', gc_customer_id: GC } })).toMatchObject({ ok: true, p: { allow_duplicate_name: true, bill_to_party: 'gc', gc_customer_id: GC } })
  })
  it('refuses a missing name or address, a bad id, a bad price, a bad kind, a GC bill-to with no GC, a bad link, a bad email — each in words', () => {
    expect(jobInput('plan_job', {})).toMatchObject({ ok: false, error: expect.stringContaining('plan_job needs job') })
    expect(jobInput('plan_job', { job: { ...JOB, job_name: ' ' } })).toMatchObject({ ok: false })
    expect(jobInput('plan_job', { job: { ...JOB, job_address: '' } })).toMatchObject({ ok: false })
    expect(jobInput('plan_job', { job: { ...JOB, customer_id: 'ZZ' } })).toMatchObject({ ok: false })
    expect(jobInput('plan_job', { job: { ...JOB, service_type_id: 'plumbing' } })).toMatchObject({ ok: false })
    expect(jobInput('plan_job', { job: { ...JOB, revenue: -1 } })).toMatchObject({ ok: false, error: expect.stringContaining('revenue') })
    expect(jobInput('plan_job', { job: { ...JOB, revenue: 'a dollar' } })).toMatchObject({ ok: false, error: expect.stringContaining('revenue') })
    expect(jobInput('plan_job', { job: { ...JOB, kind: 'repair' } })).toMatchObject({ ok: false, error: expect.stringContaining('kind') })
    expect(jobInput('plan_job', { job: { ...JOB, bill_to_party: 'gc' } })).toMatchObject({ ok: false, error: expect.stringContaining('gc_customer_id') })
    expect(jobInput('plan_job', { job: { ...JOB, bill_to_party: 'owner' } })).toMatchObject({ ok: false })
    expect(jobInput('plan_job', { job: { ...JOB, job_plans_link: 'drive folder' } })).toMatchObject({ ok: false, error: expect.stringContaining('job_plans_link') })
    expect(jobInput('plan_job', { job: { ...JOB, customer_email: 'not an email' } })).toMatchObject({ ok: false, error: expect.stringContaining('customer_email') })
    expect(jobInput('plan_job', { job: { ...JOB, development_id: 'the site' } })).toMatchObject({ ok: false })
  })
  it('apply needs the plan_hash', () => {
    expect(jobInput('apply_job', { job: JOB })).toMatchObject({ ok: false, error: expect.stringContaining('plan_hash') })
    expect(jobInput('apply_job', { job: JOB, plan_hash: HASH.toUpperCase() })).toMatchObject({ ok: true, planHash: HASH })
    expect(writeRpcBody('apply_job', { job: JOB, plan_hash: HASH })).toMatchObject({ ok: true, step: 'apply', planHash: HASH, dryRunBody: null })
  })
})

describe('readNewJobWorld — the reads the door sees', () => {
  it('reads the customer, the service type, the settings and the same-name jobs, and the optional rows only when named', async () => {
    const seen: string[] = []
    const reads: JobReads = {
      rows: async (table, query) => {
        seen.push(`${table}?${query}`)
        if (table === 'customers') return [{ id: CUSTOMER, name: 'ZZ Test Customer', customer_type: 'residential', contact_info: null }]
        if (table === 'service_types') return [{ id: SERVICE, name: 'Plumbing' }]
        if (table === 'app_settings') return [{ key: COMPANY_OWNER_USER_ID_KEY, value_text: OWNER }]
        if (table === 'jobs_ledger') return [{ id: 'j1', job_name: 'zz test seat walk', status: 'waiting', click_number: '', hcp_number: '' }, { id: 'j2', job_name: 'ZZ TEST seat walk two', status: 'working', click_number: '', hcp_number: '' }]
        return []
      },
    }
    const w = await readNewJobWorld(reads, p(), ME)
    expect(seen).toEqual([
      `customers?select=id,name,customer_type,contact_info&id=eq.${CUSTOMER}`,
      `service_types?select=id,name&id=eq.${SERVICE}`,
      `app_settings?select=key,value_text&key=in.(${COMPANY_OWNER_USER_ID_KEY},job_owner_override_${DEV},${JOB_OWNER_OVERRIDE_DEFAULT_KEY})`,
      `jobs_ledger?select=id,job_name,status,click_number,hcp_number&customer_id=eq.${CUSTOMER}&status=neq.paid&job_name=ilike.${encodeURIComponent('ZZ TEST seat walk')}`,
    ])
    // The ilike over-matches on purpose; the kernel keeps the exact name, case aside.
    expect(w.sameName.map((j) => j.id)).toEqual(['j1'])
    expect(w.development).toBeNull()
    expect(w.bid).toBeNull()
    const seen2: string[] = []
    await readNewJobWorld({ rows: async (table, query) => { seen2.push(`${table}?${query}`); return [] } }, p({ development_id: SITE, project_id: PROJECT, bid_id: BID, bill_to_party: 'gc', gc_customer_id: GC }), ME)
    expect(seen2).toContain(`developments?select=id,name&id=eq.${SITE}`)
    expect(seen2).toContain(`projects?select=id,name,master_user_id&id=eq.${PROJECT}`)
    expect(seen2).toContain(`bids?select=id,bid_number,project_name&id=eq.${BID}`)
    expect(seen2).toContain(`customers?select=id,name,customer_type,contact_info&id=eq.${GC}`)
  })
})

describe('jobMasterUser — the New Job form’s owner rule', () => {
  const rows = (...r: Array<{ key: string; value_text: string | null }>) => r
  it('agrees with resolveEffectiveJobMasterUserId’s pure half on every branch', () => {
    const cases = [
      rows({ key: COMPANY_OWNER_USER_ID_KEY, value_text: OWNER }, { key: `job_owner_override_${DEV}`, value_text: 'x' }),
      rows({ key: `job_owner_override_${DEV}`, value_text: 'personal' }, { key: JOB_OWNER_OVERRIDE_DEFAULT_KEY, value_text: 'org' }),
      rows({ key: JOB_OWNER_OVERRIDE_DEFAULT_KEY, value_text: 'org' }),
      rows({ key: COMPANY_OWNER_USER_ID_KEY, value_text: '  ' }),
      rows(),
    ]
    for (const settings of cases) {
      expect(jobMasterUser(world({ settings }), p()).id).toBe(chooseJobOwnerFromOverrideRows(settings, DEV))
    }
    expect(jobMasterUser(world({ settings: [] }), p()).how).toContain('you')
    expect(jobMasterUser(world(), p()).how).toContain('company owner')
  })
  it('a project-linked job belongs to the project’s master', () => {
    const w = world({ project: { id: PROJECT, name: 'Oak Hill', master_user_id: 'master-1' } })
    expect(jobMasterUser(w, p({ project_id: PROJECT }))).toEqual({ id: 'master-1', how: "the project's master (Oak Hill)" })
    expect(jobMasterUser(w, p()).id).toBe(OWNER)
  })
})

describe('newJobRow — the form’s payload, column for column', () => {
  it('Title-Cases the address, fills the customer’s email and phone when left out, and keeps the typed ones', () => {
    const row = newJobRow(p(), world())
    expect(row).toEqual({
      master_user_id: OWNER,
      hcp_number: '',
      click_number: '',
      job_name: 'ZZ TEST seat walk',
      job_address: titleCaseAddress('123 main st, austin tx 78701'),
      customer_id: CUSTOMER,
      gc_customer_id: null,
      bill_to_party: 'customer',
      bill_copy_other_party: false,
      show_bills_to_other_party: false,
      customer_address_id: null,
      development_id: null,
      customer_name: 'ZZ Test Customer',
      customer_email: 'zz@example.com',
      customer_phone: '5125550100',
      google_drive_link: null,
      job_pictures_link: null,
      job_plans_link: null,
      revenue: 1,
      project_id: null,
      bid_id: null,
      service_type_id: SERVICE,
      account_manager_user_id: null,
      account_manager_relationship: null,
    })
    expect(row.job_address).toBe('123 Main St, Austin TX 78701')
    const typed = newJobRow(p({ customer_name: 'Robert', customer_email: 'r@example.com', customer_phone: '5125550199' }), world())
    expect(typed).toMatchObject({ customer_name: 'Robert', customer_email: 'r@example.com', customer_phone: '5125550199' })
    expect(customerContact({ id: CUSTOMER, name: null, customer_type: null, contact_info: { phone: ' ' } })).toEqual({ email: null, phone: null })
    // Every column the form inserts is one the row carries (createJob's insert).
    const insert = FORM.slice(FORM.indexOf("async function createJob()"), FORM.indexOf('.select(\'id\')', FORM.indexOf("async function createJob()")))
    for (const col of Object.keys(row)) expect(insert).toContain(`${col}:`)
  })
  it('a GC bill-to with the GC read holds; with no GC row it falls back to the customer (v2.3345)', () => {
    const w = world({ gcCustomer: { id: GC, name: 'Big GC', customer_type: 'commercial', contact_info: null } })
    expect(newJobRow(p({ bill_to_party: 'gc', gc_customer_id: GC }), w)).toMatchObject({ bill_to_party: 'gc', gc_customer_id: GC })
    expect(newJobRow(p({ bill_to_party: 'gc', gc_customer_id: GC }), world())).toMatchObject({ bill_to_party: 'customer', gc_customer_id: null })
  })
})

describe('newJobDryRun — the plan', () => {
  it('replies with the row, the owner and why, the readiness and what it does not do', () => {
    const dry = newJobDryRun(p(), world())
    expect(dry.ok).toBe(true)
    if (!dry.ok) return
    expect(dry.reply).toMatchObject({
      action: 'create',
      customer: { id: CUSTOMER, name: 'ZZ Test Customer', type: 'residential' },
      service_type: { id: SERVICE, name: 'Plumbing' },
      master_user: { id: OWNER },
      row: { job_name: 'ZZ TEST seat walk', revenue: 1 },
      kind_after: 'service',
      same_name_live_jobs: [],
    })
    const readiness = dry.reply.readiness as Record<string, string>
    expect(readiness.revenue).toContain('1')
    expect(readiness.customer_email).toContain('zz@example.com')
    expect(readiness.status).toContain('plan_job_update')
    // v2.6826: a Stripe bill is numbered from the HCP or Click number, and the plan says when the job has none.
    expect(readiness.number).toContain('none')
    const numbered = newJobDryRun(p({ click_number: '9293' }), world({ nextNumber: '9293' }))
    if (!numbered.ok) throw new Error(numbered.refused)
    expect((numbered.reply.readiness as Record<string, string>).number).toBe('9293')
    expect(dry.reply.not_done).toHaveLength(3)
    const noPrice = newJobDryRun(p({ revenue: 0 }), world({ customer: { id: CUSTOMER, name: 'ZZ', customer_type: null, contact_info: null } }))
    if (!noPrice.ok) throw new Error(noPrice.refused)
    expect((noPrice.reply.readiness as Record<string, string>).revenue).toContain('none')
    expect((noPrice.reply.readiness as Record<string, string>).customer_email).toContain('none')
  })
  it('refuses a customer, service type, development, project, bid or GC that is not visible, each naming the finder', () => {
    expect(newJobDryRun(p(), world({ customer: null }))).toMatchObject({ ok: false, refused: expect.stringContaining('find_customer') })
    expect(newJobDryRun(p(), world({ serviceType: null }))).toMatchObject({ ok: false, refused: expect.stringContaining('service_types') })
    expect(newJobDryRun(p({ development_id: SITE }), world())).toMatchObject({ ok: false, refused: expect.stringContaining('developments') })
    expect(newJobDryRun(p({ project_id: PROJECT }), world())).toMatchObject({ ok: false, refused: expect.stringContaining('projects') })
    expect(newJobDryRun(p({ bid_id: BID }), world())).toMatchObject({ ok: false, refused: expect.stringContaining('find_bid') })
    expect(newJobDryRun(p({ bill_to_party: 'gc', gc_customer_id: GC }), world())).toMatchObject({ ok: false, refused: expect.stringContaining('GC customer') })
  })
  it('refuses a live job already wearing the name unless allow_duplicate_name, naming the jobs', () => {
    const w = world({ sameName: [{ id: 'j1', job_name: 'ZZ TEST seat walk', status: 'working', click_number: '9003', hcp_number: '' }] })
    expect(newJobDryRun(p(), w)).toMatchObject({ ok: false, refused: expect.stringContaining('JP9003 (working)') })
    const dry = newJobDryRun(p({ allow_duplicate_name: true }), w)
    expect(dry).toMatchObject({ ok: true, reply: { same_name_live_jobs: [{ id: 'j1', label: 'JP9003', status: 'working' }] } })
  })
  it('hashes the payload with the row and the owner, so a changed customer email or owner refuses the apply', async () => {
    const a = newJobDryRun(p(), world())
    const b = newJobDryRun(p(), world({ customer: { id: CUSTOMER, name: 'ZZ Test Customer', customer_type: 'residential', contact_info: { email: 'other@example.com' } } }))
    const c = newJobDryRun(p(), world({ settings: [] }))
    if (!a.ok || !b.ok || !c.ok) throw new Error('refused')
    const ha = await planHash('plan_job', p(), a.reply)
    expect(await planHash('plan_job', p(), a.reply)).toBe(ha)
    expect(await planHash('plan_job', p(), b.reply)).not.toBe(ha)
    expect(await planHash('plan_job', p(), c.reply)).not.toBe(ha)
    expect(planReply('plan_job', a.reply, ha).next).toContain('apply_job')
  })
})

describe('the words after', () => {
  it('names the job by its number, else its name, and says the next press', () => {
    expect(jobShortLabel({ click_number: '9003' })).toBe('JP9003')
    expect(jobShortLabel({ hcp_number: 'HCP-12' })).toBe('HCP-12')
    expect(jobShortLabel({ job_name: 'ZZ TEST seat walk' })).toBe('ZZ TEST seat walk')
    const words = jobAppliedWords({ id: 'j9', job_name: 'ZZ TEST seat walk', click_number: '', hcp_number: '' }, { asked: 'service', saved: true })
    expect(words).toMatchObject({ job_id: 'j9', label: 'ZZ TEST seat walk', kind: 'service' })
    expect(String(words.next)).toContain('plan_job_update')
    expect(jobAppliedWords({ id: 'j9' }, { asked: 'project', saved: false, why: 'refused' }).kind).toBe('not saved: refused')
    expect(jobAppliedWords({ id: 'j9' }, { asked: null, saved: false }).kind).toBeNull()
    expect(alreadyApplied('apply_job', { target: 'j9', at: null })).toContain('as job j9')
  })
})

describe('the update verbs (v2.6793, PR 2)', () => {
  const JOBID = '99999999-1111-4111-8111-111111111111'
  const AM = 'ffffffff-3333-4333-8333-333333333333'
  const row = (over: Partial<JobRow> = {}): JobRow => ({
    id: JOBID, status: 'waiting', updated_at: '2026-11-09T15:00:00+00:00', master_user_id: OWNER,
    job_name: 'ZZ TEST seat walk', job_address: '123 Main St, Austin TX 78701', hcp_number: '', click_number: '', customer_id: CUSTOMER, customer_name: 'ZZ Test Customer', customer_email: 'zz@example.com', customer_phone: null, service_type_id: SERVICE,
    development_id: null, project_id: null, bid_id: null, bill_to_party: 'customer', gc_customer_id: null, google_drive_link: null, job_pictures_link: null, job_plans_link: null, account_manager_user_id: null, revenue: 1, pct_complete: 0, kind: null,
    ...over,
  })
  const LINE: JobLineRow = { id: 'line-1', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 1, line_kind: 'work', invoice_id: null, sequence_order: 0 }
  const up = (over: Record<string, unknown>): JobUpdatePayload => {
    const built = jobUpdateInput('plan_job_update', { update: { job_id: JOBID, ...over } })
    if (!built.ok) throw new Error(built.error)
    return built.p
  }
  it('holds the columns to the Edit Job form’s own payload and the statuses to the table’s CHECK', () => {
    const SLICES = readFileSync('src/lib/jobs/jobFormAutosaveSlices.ts', 'utf8')
    const payload = SLICES.slice(SLICES.indexOf('export function buildEditJobIdentityUpdatePayload'), SLICES.indexOf('export function identitySliceReadyToSave'))
    for (const col of UPDATE_COLUMNS) {
      if (col === 'revenue' || col === 'pct_complete' || col === 'kind') continue // the price slice, the Stages percent, the kind press
      expect(payload).toContain(`${col}:`)
    }
    const BASELINE = readFileSync('supabase/migrations/20250101000000_baseline.sql', 'utf8')
    expect(BASELINE).toContain(`CONSTRAINT "jobs_ledger_status_check" CHECK (("status" = ANY (ARRAY[${JOB_STATUSES.map((s) => `'${s}'::"text"`).join(', ')}])))`)
    expect(Object.keys(STATUS_WORDS)).toEqual([...JOB_STATUSES])
  })
  it('shapes the set column by column, the status, the reason, and refuses an unknown column, a cleared required column or nothing to change', () => {
    expect(up({ set: { job_address: ' 500 oak st ', revenue: '12.5', pct_complete: 40, kind: 'Project', customer_email: 'a@b.co', customer_phone: '' }, status: 'READY_TO_BILL', reason: 'the walk' })).toEqual({
      action: 'update', job_id: JOBID, set: { job_address: '500 Oak St', revenue: 12.5, pct_complete: 40, kind: 'project', customer_email: 'a@b.co', customer_phone: null }, status: 'ready_to_bill', reason: 'the walk',
    })
    expect(up({ set: { development_id: null, kind: null } })).toMatchObject({ set: { development_id: null, kind: null } })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID } })).toMatchObject({ ok: false, error: expect.stringContaining('nothing to change') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { status: 'billed' } } })).toMatchObject({ ok: false, error: expect.stringContaining('A status is `status`') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { payments_made: 5 } } })).toMatchObject({ ok: false, error: expect.stringContaining('not a column this verb changes') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { job_name: null } } })).toMatchObject({ ok: false, error: expect.stringContaining('cannot be cleared') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { job_name: ' ' } } })).toMatchObject({ ok: false, error: expect.stringContaining('required') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { pct_complete: 101 } } })).toMatchObject({ ok: false, error: expect.stringContaining('0 to 100') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { customer_id: 'robert' } } })).toMatchObject({ ok: false, error: expect.stringContaining('find_customer') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, set: { kind: 'repair' } } })).toMatchObject({ ok: false, error: expect.stringContaining('kind') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, status: 'done' } })).toMatchObject({ ok: false, error: expect.stringContaining('status is one of') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: 'JP9003', status: 'working' } })).toMatchObject({ ok: false, error: expect.stringContaining('find_job') })
    expect(jobUpdateInput('apply_job_update', { update: { job_id: JOBID, status: 'working' } })).toMatchObject({ ok: false, error: expect.stringContaining('plan_hash') })
    expect(writeRpcBody('apply_job_update', { update: { job_id: JOBID, status: 'working' }, plan_hash: HASH })).toMatchObject({ ok: true, rpc: null, step: 'apply', planHash: HASH, target: JOBID })
  })
  it('reads the job with every column and each row a new id names', async () => {
    const seen: string[] = []
    const reads: JobReads = { rows: async (table, query) => { seen.push(`${table}?${query}`); return table === 'jobs_ledger' ? [row()] : table === 'bids' ? [{ id: BID, project_name: 'Oak Hill' }] : [{ id: AM, name: 'Ana' }] } }
    const w = await readJobUpdateWorld(reads, up({ set: { bid_id: BID, account_manager_user_id: AM, job_name: 'x' } }))
    expect(seen[0]).toBe(`jobs_ledger?select=id,status,updated_at,master_user_id,${UPDATE_COLUMNS.join(',')},prior_numbers&id=eq.${JOBID}`)
    expect(seen).toContain(`bids?select=id,project_name&id=eq.${BID}`)
    expect(seen).toContain(`users?select=id,name&id=eq.${AM}`)
    expect(seen).toHaveLength(3)
    expect(w.named).toEqual({ bid_id: { id: BID, name: 'Oak Hill' }, account_manager_user_id: { id: AM, name: 'Ana' } })
  })
  it('walks the status one neighbour at a time, forward and back', () => {
    expect(statusSteps('waiting', 'ready_to_bill')).toEqual(['working', 'ready_to_bill'])
    expect(statusSteps('paid', 'working')).toEqual(['billed', 'ready_to_bill', 'working'])
    expect(statusSteps('billed', 'billed')).toEqual([])
    expect(statusSteps('waiting', 'paid')).toEqual(['working', 'ready_to_bill', 'billed', 'paid'])
  })
  it('the plan shows before → after with the no-ops dropped, the steps with the send-back warning, and refuses a plan that changes nothing', () => {
    const dry = jobUpdateDryRun(up({ set: { revenue: 25, job_name: 'ZZ TEST seat walk', customer_phone: '5125550199' }, status: 'ready_to_bill' }), { job: row(), named: {}, lines: [] })
    if (!dry.ok) throw new Error(dry.refused)
    expect(dry.reply).toMatchObject({
      action: 'update',
      job: { id: JOBID, label: 'ZZ TEST seat walk', status: 'waiting', status_words: 'Waiting' },
      changes: [{ column: 'revenue', before: 1, after: 25 }, { column: 'customer_phone', before: null, after: '5125550199' }],
      patch: { revenue: 25, customer_phone: '5125550199' },
      status: { from: 'waiting', to: 'ready_to_bill', steps: [{ to: 'working', words: 'Waiting → Working' }, { to: 'ready_to_bill', words: 'Working → Ready to Bill' }] },
    })
    const back = jobUpdateDryRun(up({ status: 'working' }), { job: row({ status: 'ready_to_bill' }), named: {}, lines: null })
    if (!back.ok) throw new Error(back.refused)
    expect(String((back.reply.status as { steps: Array<{ words: string }> }).steps[0]?.words)).toContain('deletes the job')
    const billed = jobUpdateDryRun(up({ status: 'billed' }), { job: row({ status: 'ready_to_bill' }), named: {}, lines: null })
    if (!billed.ok) throw new Error(billed.refused)
    expect(String((billed.reply.status as { steps: Array<{ words: string }> }).steps[0]?.words)).toContain('plan_bill')
    // A price typed as the row holds it is a no-op; so is the status it already has.
    expect(jobUpdateDryRun(up({ set: { revenue: '1' }, status: 'waiting' }), { job: row(), named: {}, lines: [LINE] })).toMatchObject({ ok: false, refused: expect.stringContaining('already reads that way') })
    expect(jobUpdateDryRun(up({ set: { job_name: 'ZZ TEST seat walk' } }), { job: row(), named: {}, lines: [] })).toMatchObject({ ok: false, refused: expect.stringContaining('Nothing to apply') })
  })
  it('refuses a job or a named row not visible, a GC bill-to with no GC, and names the new row’s name in the change', () => {
    expect(jobUpdateDryRun(up({ status: 'working' }), { job: null, named: {}, lines: null })).toMatchObject({ ok: false, refused: expect.stringContaining('find_job') })
    expect(jobUpdateDryRun(up({ set: { bid_id: BID } }), { job: row(), named: { bid_id: null }, lines: null })).toMatchObject({ ok: false, refused: expect.stringContaining('find_bid') })
    expect(jobUpdateDryRun(up({ set: { bill_to_party: 'gc' } }), { job: row(), named: {}, lines: [] })).toMatchObject({ ok: false, refused: expect.stringContaining('gc_customer_id') })
    const dry = jobUpdateDryRun(up({ set: { bid_id: BID } }), { job: row(), named: { bid_id: { id: BID, name: 'Oak Hill' } }, lines: null })
    expect(dry).toMatchObject({ ok: true, reply: { changes: [{ column: 'bid_id', before: null, after: BID, named: 'Oak Hill' }] } })
  })
  it('hashes the before values and updated_at, so a row changed since refuses the apply', async () => {
    const p1 = up({ set: { revenue: 25 } })
    const a = jobUpdateDryRun(p1, { job: row(), named: {}, lines: [] })
    const b = jobUpdateDryRun(p1, { job: row({ updated_at: '2026-11-09T15:01:00+00:00' }), named: {}, lines: [] })
    const c = jobUpdateDryRun(p1, { job: row({ revenue: 2 }), named: {}, lines: [] })
    if (!a.ok || !b.ok || !c.ok) throw new Error('refused')
    const ha = await planHash('plan_job_update', p1, a.reply)
    expect(await planHash('plan_job_update', p1, a.reply)).toBe(ha)
    expect(await planHash('plan_job_update', p1, b.reply)).not.toBe(ha)
    expect(await planHash('plan_job_update', p1, c.reply)).not.toBe(ha)
    expect(planReply('plan_job_update', a.reply, ha).next).toContain('apply_job_update')
    expect(alreadyApplied('apply_job_update', { target: JOBID, at: null })).toContain('on this job')
  })
  it('the words after: what landed, where the steps stopped, and the next press', () => {
    const job = { id: JOBID, job_name: 'ZZ TEST seat walk' }
    const fine = jobUpdateAppliedWords(job, { changes: [{ column: 'revenue', before: 1, after: 25 }], held: null }, { from: 'waiting', steps: [{ to: 'working', ok: true }, { to: 'ready_to_bill', ok: true }] })
    expect(fine).toMatchObject({ job_id: JOBID, label: 'ZZ TEST seat walk', status: { from: 'waiting', now: 'ready_to_bill' } })
    expect(String(fine.next)).toContain('plan_bill')
    const stopped = jobUpdateAppliedWords(job, { changes: [], held: null }, { from: 'waiting', steps: [{ to: 'working', ok: true }, { to: 'ready_to_bill', ok: false, error: 'Not authorized to update job status' }] })
    expect(stopped).toMatchObject({ status: { now: 'working' } })
    expect(String(stopped.next)).toContain('stopped at Working: Not authorized')
    const held = jobUpdateAppliedWords(job, { changes: [], held: 'This account could not change revenue on this job (RLS let no row through).' }, null)
    expect(held.held).toContain('RLS')
    expect(String(held.next)).toContain('get_job')
  })
  it('the server declares both verbs, PATCHes the row and walks update_job_status step by step', () => {
    expect(SERVER).toContain("case 'plan_job_update':")
    expect(SERVER).toContain("name: 'apply_job_update',")
    expect(SERVER).toContain("await restRows(session, 'PATCH', 'jobs_ledger', `id=eq.${job.id}`, patch)")
    expect(SERVER).toContain("await restPost(session, 'rpc/update_job_status', { p_job_id: job.id, p_to_status: to })")
  })
})

describe('the line item the price rides on (v2.8555, punch list #293)', () => {
  const JOBID = '99999999-1111-4111-8111-111111111111'
  const LINE: JobLineRow = { id: 'line-1', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 1, line_kind: 'work', invoice_id: null, sequence_order: 0 }
  const row = (over: Partial<JobRow> = {}): JobRow => ({ id: JOBID, status: 'billed', updated_at: '2026-11-24T15:00:00+00:00', master_user_id: OWNER, job_name: 'ZZ TEST seat walk', hcp_number: '', click_number: '9293', revenue: 1, ...over })
  const up = (over: Record<string, unknown>): JobUpdatePayload => {
    const built = jobUpdateInput('plan_job_update', { update: { job_id: JOBID, ...over } })
    if (!built.ok) throw new Error(built.error)
    return built.p
  }

  it('the row is the form’s own for one named work line, and the form sums it to the price', () => {
    const formRow = fixtureInsertRows(JOBID, [{ id: 'minted-by-the-form', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 12.5, line_description: '', invoice_id: null }])[0]
    const { id: _formId, ...formColumns } = formRow as Record<string, unknown>
    expect(priceLineRow(JOBID, 'ZZ TEST seat walk', 12.5)).toEqual(formColumns)
    // What the Bill tab's save would write as the price with that line on the form: the price, not 0.
    expect(jobFormRevenueDollars([{ name: 'ZZ TEST seat walk', count: 1, line_unit_price: 12.5 }], 0)).toBe(12.5)
    expect(jobFormRevenueDollars([], 0)).toBe(0)
    // A price of 0 is written as no price, as the form writes it.
    expect(priceLineRow(JOBID, 'x', 0).line_unit_price).toBeNull()
  })
  it('sums the lines as the form does', () => {
    const cases: JobLineRow[][] = [
      [],
      [LINE],
      [{ ...LINE, count: 3, line_unit_price: '19.99' }, { ...LINE, id: 'l2', name: ' ', line_unit_price: 500 }],
      [{ ...LINE, count: 0, line_unit_price: 40 }, { ...LINE, id: 'l2', name: 'Loyalty', line_kind: 'discount', line_unit_price: -4 }, { ...LINE, id: 'l3', line_unit_price: null }],
    ]
    for (const lines of cases) {
      expect(linesTotalDollars(lines)).toBe(revenueDollarsFromFixtures(lines.map((l) => ({ name: l.name ?? '', count: Number(l.count), line_unit_price: l.line_unit_price == null ? null : Number(l.line_unit_price) }))))
    }
    expect(linesTotalDollars(cases[2] as JobLineRow[])).toBe(59.97)
  })
  it('says dollars plainly and names a line as the form saves the name', () => {
    expect([usd(1), usd(12.5), usd(1250), usd(0)]).toEqual(['$1', '$12.50', '$1,250', '$0'])
    expect(lineNameOf('  Water   heater  swap ')).toBe('Water heater swap')
    expect(lineNameOf(undefined)).toBeNull()
    expect(lineNameOf('  ')).toBeNull()
    expect(lineNameOf(7)).toBe(false)
    expect(lineNameOf('x'.repeat(201))).toBe(false)
  })
  it('plan_job plans one line of 1 at the price, named line_name or the job’s name, and none at a price of 0', async () => {
    const dry = newJobDryRun(p(), world())
    if (!dry.ok) throw new Error(dry.refused)
    expect(dry.reply.line_item).toEqual({ write: 'insert', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 1, words: 'one line item, "ZZ TEST seat walk", 1 × $1 — the Bill tab\'s lines total the price' })
    const named = newJobDryRun(p({ line_name: ' Water  heater swap ', revenue: 1250 }), world())
    if (!named.ok) throw new Error(named.refused)
    expect(named.reply.line_item).toMatchObject({ name: 'Water heater swap', line_unit_price: 1250, words: expect.stringContaining('1 × $1,250') })
    for (const none of [newJobDryRun(p({ revenue: 0 }), world()), newJobDryRun(p({ revenue: undefined }), world())]) {
      if (!none.ok) throw new Error(none.refused)
      expect(none.reply.line_item).toBeNull()
    }
    // The line is in what the hash commits to.
    expect(await planHash('plan_job', p(), dry.reply)).not.toBe(await planHash('plan_job', p(), { ...dry.reply, line_item: null }))
    expect(String((dry.reply.not_done as string[])[0])).toContain('more line items')
  })
  it('plan_job refuses a line_name with no price, and one that is not text', () => {
    expect(jobInput('plan_job', { job: { ...JOB, revenue: 0, line_name: 'Swap' } })).toMatchObject({ ok: false, error: expect.stringContaining('give revenue') })
    expect(jobInput('plan_job', { job: { ...JOB, revenue: undefined, line_name: 'Swap' } })).toMatchObject({ ok: false, error: expect.stringContaining('give revenue') })
    expect(jobInput('plan_job', { job: { ...JOB, line_name: 5 } })).toMatchObject({ ok: false, error: expect.stringContaining('line_name') })
    expect(jobInput('plan_job', { job: { ...JOB, line_name: 'Swap' } })).toMatchObject({ ok: true, p: { line_name: 'Swap' } })
  })
  it('a price with no line under it gets its line, even when the price does not change', () => {
    const same = priceLinePlan({ label: 'JP9293', jobName: 'ZZ TEST seat walk', priceBefore: 1, priceAfter: 1, lines: [] })
    expect(same).toMatchObject({ ok: true, line: { write: 'insert', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 1, words: expect.stringContaining('has a price and no line item') } })
    const moved = priceLinePlan({ label: 'JP9293', jobName: 'ZZ TEST seat walk', priceBefore: 1, priceAfter: 25, lines: [], lineName: 'Swap' })
    expect(moved).toMatchObject({ ok: true, line: { write: 'insert', name: 'Swap', line_unit_price: 25, words: expect.stringContaining('1 × $25') } })
    expect(priceLinePlan({ label: 'JP9293', jobName: 'x', priceBefore: 1, priceAfter: 0, lines: [] })).toEqual({ ok: true, line: null })
    expect(priceLinePlan({ label: 'JP9293', jobName: 'x', priceBefore: 0, priceAfter: 0, lines: [] })).toEqual({ ok: true, line: null })
  })
  it('one plain unbilled line of 1 that totals the price moves with it; a price of 0 clears its price', () => {
    expect(priceLinePlan({ label: 'JP9293', jobName: 'x', priceBefore: 1, priceAfter: 25, lines: [LINE] })).toEqual({
      ok: true,
      line: { write: 'update', id: 'line-1', name: 'ZZ TEST seat walk', count: 1, before: 1, line_unit_price: 25, words: 'the line item "ZZ TEST seat walk" goes from $1 to $25 with the price, so the Bill tab\'s lines still total it' },
    })
    expect(priceLinePlan({ label: 'JP9293', jobName: 'x', priceBefore: 1, priceAfter: 0, lines: [{ ...LINE, line_unit_price: '1.00' }] })).toMatchObject({ ok: true, line: { write: 'update', before: 1, line_unit_price: null } })
    // The price as the job holds it touches no line, whatever the lines are.
    expect(priceLinePlan({ label: 'JP9293', jobName: 'x', priceBefore: 1, priceAfter: 1, lines: [LINE, { ...LINE, id: 'l2' }] })).toEqual({ ok: true, line: null })
  })
  it('refuses a price beside lines that are not its to change, each with its reason and the Bill tab as the door', () => {
    const plan = (lines: JobLineRow[], priceBefore = 1) => priceLinePlan({ label: 'JP9293', jobName: 'x', priceBefore, priceAfter: 25, lines })
    expect(plan([LINE, { ...LINE, id: 'l2', line_unit_price: 4 }], 5)).toMatchObject({ ok: false, refused: expect.stringContaining('carries 2 line items totalling $5') })
    expect(plan([{ ...LINE, invoice_id: 'inv-1' }])).toMatchObject({ ok: false, refused: expect.stringContaining('is on a bill') })
    expect(plan([{ ...LINE, count: 2, line_unit_price: 0.5 }])).toMatchObject({ ok: false, refused: expect.stringContaining('is 2 of a unit price') })
    expect(plan([{ ...LINE, line_kind: 'discount', line_unit_price: -1 }], -1)).toMatchObject({ ok: false, refused: expect.stringContaining('is a discount') })
    expect(plan([LINE], 36)).toMatchObject({ ok: false, refused: expect.stringContaining('totals $1 while the job\'s price is $36') })
    expect(plan([{ ...LINE, name: ' ' }])).toMatchObject({ ok: false, refused: expect.stringContaining('has no name') })
    for (const refused of [plan([LINE, { ...LINE, id: 'l2' }], 2), plan([{ ...LINE, invoice_id: 'inv-1' }])]) {
      expect(refused).toMatchObject({ ok: false, refused: expect.stringContaining("Change the lines on the job's Bill tab") })
    }
  })
  it('plan_job_update reads the job’s lines only when the price is in set', async () => {
    const seen: string[] = []
    const reads: JobReads = { rows: async (table, query) => { seen.push(`${table}?${query}`); return table === 'jobs_ledger' ? [row()] : table === 'jobs_ledger_fixtures' ? [LINE] : [] } }
    const withPrice = await readJobUpdateWorld(reads, up({ set: { revenue: 25 } }))
    expect(seen).toContain(`jobs_ledger_fixtures?select=id,name,count,line_unit_price,line_kind,invoice_id,sequence_order&job_id=eq.${JOBID}&order=sequence_order.asc,id.asc`)
    expect(withPrice.lines).toEqual([LINE])
    seen.length = 0
    const without = await readJobUpdateWorld(reads, up({ status: 'paid' }))
    expect(seen.some((q) => q.startsWith('jobs_ledger_fixtures'))).toBe(false)
    expect(without.lines).toBeNull()
  })
  it('requires an evidenced correction for a changed billed or paid price', () => {
    for (const status of ['billed', 'paid']) {
      expect(jobUpdateDryRun(up({ set: { revenue: 25 } }), { job: row({ status }), named: {}, lines: [LINE] }))
        .toMatchObject({ ok: false, refused: expect.stringContaining('plan_billing_correction') })
    }
  })
  it('the plan for a job the seat made before: the same price, the line it never had, and nothing else', async () => {
    const dry = jobUpdateDryRun(up({ set: { revenue: 1 } }), { job: row({ status: 'working' }), named: {}, lines: [] })
    if (!dry.ok) throw new Error(dry.refused)
    expect(dry.reply).toMatchObject({ changes: [], patch: {}, status: null, line_item: { write: 'insert', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 1, words: expect.stringContaining('JP9293 has a price and no line item') } })
    // With the line down the same call is a no-op again, and the hash follows the lines.
    expect(jobUpdateDryRun(up({ set: { revenue: 1 } }), { job: row({ status: 'working' }), named: {}, lines: [LINE] })).toMatchObject({ ok: false, refused: expect.stringContaining('Nothing to apply') })
    const moved = jobUpdateDryRun(up({ set: { revenue: 25 } }), { job: row({ status: 'working' }), named: {}, lines: [LINE] })
    const movedOther = jobUpdateDryRun(up({ set: { revenue: 25 } }), { job: row({ status: 'working' }), named: {}, lines: [{ ...LINE, id: 'line-2' }] })
    if (!moved.ok || !movedOther.ok) throw new Error('refused')
    expect(moved.reply).toMatchObject({ changes: [{ column: 'revenue', before: 1, after: 25 }], patch: { revenue: 25 }, line_item: { write: 'update', id: 'line-1', before: 1, line_unit_price: 25 } })
    const p1 = up({ set: { revenue: 25 } })
    expect(await planHash('plan_job_update', p1, moved.reply)).not.toBe(await planHash('plan_job_update', p1, movedOther.reply))
    expect(String((moved.reply.not_done as string[])[0])).toContain('line items')
  })
  it('the plan refuses lines it may not change, lines it did not read, and a line_name with no line to name', () => {
    expect(jobUpdateDryRun(up({ set: { revenue: 25 } }), { job: row({ status: 'working', revenue: 5 }), named: {}, lines: [LINE, { ...LINE, id: 'l2', line_unit_price: 4 }] })).toMatchObject({ ok: false, refused: expect.stringContaining('JP9293 carries 2 line items') })
    expect(jobUpdateDryRun(up({ set: { revenue: 25 } }), { job: row({ status: 'working' }), named: {}, lines: null })).toMatchObject({ ok: false, refused: expect.stringContaining('were not read') })
    expect(jobUpdateDryRun(up({ set: { revenue: 25 }, line_name: 'Swap' }), { job: row({ status: 'working' }), named: {}, lines: [LINE] })).toMatchObject({ ok: false, refused: expect.stringContaining('already has its line items') })
    expect(jobUpdateDryRun(up({ set: { revenue: 0 }, line_name: 'Swap' }), { job: row({ status: 'working' }), named: {}, lines: [] })).toMatchObject({ ok: false, refused: expect.stringContaining('no line at a price of 0') })
    expect(jobUpdateInput('plan_job_update', { update: { job_id: JOBID, status: 'paid', line_name: 'Swap' } })).toMatchObject({ ok: false, error: expect.stringContaining('give set.revenue') })
    expect(up({ set: { revenue: 25 }, line_name: ' The  swap ' })).toMatchObject({ line_name: 'The swap' })
    expect(jobUpdateDryRun(up({ set: { revenue: 25 }, line_name: 'Swap' }), { job: row({ status: 'working' }), named: {}, lines: [] })).toMatchObject({ ok: true, reply: { line_item: { write: 'insert', name: 'Swap', line_unit_price: 25 } } })
  })
  it('the words after say the line that was written, or that it was not and the door', () => {
    const job = { id: JOBID, job_name: 'ZZ TEST seat walk', click_number: '9293' }
    const made = jobAppliedWords(job, { asked: null, saved: false }, { write: 'insert', name: 'ZZ TEST seat walk', line_unit_price: 1, saved: true, id: 'line-1' })
    expect(made.line_item).toEqual({ wrote: 'insert', id: 'line-1', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 1 })
    expect(String(made.next)).toContain('plan_bill')
    const missed = jobAppliedWords(job, { asked: null, saved: false }, { write: 'insert', name: 'ZZ TEST seat walk', line_unit_price: 1, saved: false, why: 'RLS let no row through' })
    expect(missed.line_item).toBe('not saved: RLS let no row through')
    expect(String(missed.next)).toContain('NO line item')
    expect(String(missed.next)).toContain('plan_job_update { job_id, set: { revenue: 1 } }')
    expect(jobAppliedWords(job, { asked: null, saved: false }).line_item).toBeNull()
    const moved = jobUpdateAppliedWords(job, { changes: [{ column: 'revenue', before: 1, after: 25 }], held: null }, null, { write: 'update', name: 'ZZ TEST seat walk', line_unit_price: 25, saved: true, id: 'line-1' })
    expect(moved.line_item).toEqual({ wrote: 'update', id: 'line-1', name: 'ZZ TEST seat walk', count: 1, line_unit_price: 25 })
    expect(jobUpdateAppliedWords(job, { changes: [], held: null }, null).line_item).toBeNull()
  })
  it('the server writes the line after the job on a create, and before the price on an update', () => {
    const create = SERVER.slice(SERVER.indexOf("case 'apply_job': {"), SERVER.indexOf("case 'plan_job_update':"))
    const jobInsert = create.indexOf("await restRows(session, 'POST', 'jobs_ledger', 'select=id,click_number,hcp_number,job_name', row)")
    const lineInsert = create.indexOf("await restRows(session, 'POST', 'jobs_ledger_fixtures', 'select=id', priceLineRow(job.id, linePlan.name, linePlan.line_unit_price ?? 0))")
    expect(jobInsert).toBeGreaterThan(-1)
    expect(lineInsert).toBeGreaterThan(jobInsert)
    expect(create).toContain('jobAppliedWords(job, kind, line)')
    const update = SERVER.slice(SERVER.indexOf("case 'apply_job_update': {"), SERVER.indexOf("case 'plan_bill':"))
    const lineWrite = update.indexOf("await restRows(session, 'PATCH', 'jobs_ledger_fixtures', `id=eq.${linePlan.id}&job_id=eq.${job.id}&select=id`, { line_unit_price: linePlan.line_unit_price }, 'return=representation')")
    const pricePatch = update.indexOf("await restRows(session, 'PATCH', 'jobs_ledger', `id=eq.${job.id}`, patch)")
    expect(lineWrite).toBeGreaterThan(-1)
    expect(pricePatch).toBeGreaterThan(lineWrite)
    expect(update).toContain('The line item was not written, so nothing was changed')
    expect(update).toContain('jobUpdateAppliedWords(job, landed, status, line)')
    expect(SERVER).toContain("const SERVER_VERSION = '0.150.0'")
  })
})

describe('a number that changed is still found by (v2.8570, punch list #293)', () => {
  const JOBID = '99999999-1111-4111-8111-111111111111'
  const OTHER = '99999999-2222-4222-8222-222222222222'
  const row = (over: Partial<JobRow> = {}): JobRow => ({
    id: JOBID, status: 'working', updated_at: '2026-11-25T15:00:00+00:00', master_user_id: OWNER,
    job_name: 'ZZ TEST seat walk', job_address: '123 Main St, Austin TX 78701', hcp_number: '', click_number: 'ZZ9001', customer_id: CUSTOMER, customer_name: 'ZZ Test Customer', customer_email: 'zz@example.com', customer_phone: null, service_type_id: SERVICE,
    development_id: null, project_id: null, bid_id: null, bill_to_party: 'customer', gc_customer_id: null, google_drive_link: null, job_pictures_link: null, job_plans_link: null, account_manager_user_id: null, revenue: 1, pct_complete: 0, kind: null, prior_numbers: [],
    ...over,
  })
  const up = (over: Record<string, unknown>): JobUpdatePayload => {
    const built = jobUpdateInput('plan_job_update', { update: { job_id: JOBID, ...over } })
    if (!built.ok) throw new Error(built.error)
    return built.p
  }
  const err = (over: Record<string, unknown>): string => {
    const built = jobUpdateInput('plan_job_update', { update: { job_id: JOBID, ...over } })
    if (built.ok) throw new Error('expected a shape error')
    return built.error
  }
  const reply = (over: Record<string, unknown>, job: JobRow, wearing?: Record<string, Array<{ id: string; job_name: string | null; status: string | null; click_number: string | null; hcp_number: string | null }>>): Record<string, unknown> => {
    const dry = jobUpdateDryRun(up(over), { job, named: {}, lines: null, ...(wearing ? { wearing } : {}) })
    if (!dry.ok) throw new Error(dry.refused)
    return dry.reply
  }

  it('an entry is the app’s own shape, the tag in capitals and the number trimmed', () => {
    expect(priorNumberOf(' c#  ZZ9001 ')).toBe('C# ZZ9001')
    expect(priorNumberOf('hcp 550')).toBe('HCP 550')
    expect(priorNumberOf('C# 550-2 B')).toBe('C# 550-2 B')
    for (const bad of ['550', 'JP550', 'C#550', 'C# ', 'C# 5,5', 'HCP "5"', `C# ${'9'.repeat(41)}`, 550, null]) expect(priorNumberOf(bad)).toBe(false)
    expect(priorNumberBare('C# ZZ9001')).toBe('ZZ9001')
    expect(priorNumberBare('HCP 550')).toBe('550')
    // The app parses the same two shapes (src/lib/jobs/priorNumbers.ts).
    expect(parsePriorNumber('C# ZZ9001')).toEqual({ kind: 'click', number: 'ZZ9001' })
    expect(priorNumberEntry('hcp', '550')).toBe(priorNumberOf('HCP 550'))
  })
  it('shapes add and remove, each entry once, and refuses a bad entry, one in both lists, too many, and keep_old_number with no number', () => {
    expect(up({ prior_numbers: { add: ['c# ZZ9001', 'C# ZZ9001', 'hcp 550'], remove: ['C# ZZ9002'] } })).toEqual({ action: 'update', job_id: JOBID, set: {}, prior_numbers: { add: ['C# ZZ9001', 'HCP 550'], remove: ['C# ZZ9002'] } })
    expect(up({ set: { click_number: 'ZZ9002' }, keep_old_number: false })).toMatchObject({ keep_old_number: false })
    expect(up({ set: { click_number: 'ZZ9002' }, keep_old_number: true }).keep_old_number).toBeUndefined()
    expect(up({ status: 'working', prior_numbers: { add: [] } }).prior_numbers).toBeUndefined()
    expect(err({ prior_numbers: { add: ['ZZ9001'] } })).toContain('"ZZ9001" is not a prior number')
    expect(err({ prior_numbers: ['C# ZZ9001'] })).toContain('prior_numbers is { add?')
    expect(err({ prior_numbers: { add: 'C# ZZ9001' } })).toContain('prior_numbers is { add?')
    expect(err({ prior_numbers: { add: ['C# ZZ9001'], remove: ['c# ZZ9001'] } })).toContain('in both add and remove')
    expect(err({ prior_numbers: { add: Array.from({ length: PRIOR_NUMBERS_MAX + 1 }, (_, i) => `C# ZZ${i}`) } })).toContain(`up to ${PRIOR_NUMBERS_MAX} a list`)
    expect(err({ prior_numbers: {} })).toContain('nothing to change')
    expect(err({ set: { job_name: 'x' }, keep_old_number: false })).toContain('give set.hcp_number or set.click_number')
  })
  it('the list after a plan is the combine’s shape: what stands, the number a column gives up, what is added, each once', () => {
    const none = { hcp_number: '', click_number: '' }
    const plan = (over: Partial<Parameters<typeof priorNumbersPlan>[0]>) => {
      const got = priorNumbersPlan({ label: 'ZZ9001', list: [], old: { ...none, click_number: 'ZZ9001' }, now: { ...none, click_number: 'ZZ9001' }, keepOld: true, add: [], remove: [], ...over })
      if (!got.ok) throw new Error(got.refused)
      return got.plan
    }
    expect(plan({})).toMatchObject({ before: [], after: [], moved: false })
    expect(plan({ now: { ...none, click_number: 'ZZ9002' } })).toMatchObject({ after: ['C# ZZ9001'], kept: ['C# ZZ9001'], moved: true })
    expect(plan({ now: { ...none, click_number: 'ZZ9002' }, keepOld: false })).toMatchObject({ after: [], kept: [], not_kept: ['C# ZZ9001'], moved: false })
    // Both columns, as the combine orders them: HCP, then Click, after what the job already carried.
    expect(plan({ list: ['HCP 1'], old: { hcp_number: '550', click_number: 'ZZ9001' }, now: { hcp_number: '551', click_number: 'ZZ9002' } }).after).toEqual(['HCP 1', 'HCP 550', 'C# ZZ9001'])
    expect(priorNumbersAfter({ hcp_number: '550', click_number: 'ZZ9001', prior_numbers: [] }, { prior_numbers: ['HCP 1'] })).toEqual(['HCP 1', 'HCP 550', 'C# ZZ9001'])
    // A number first given to a job that had none keeps nothing; one cleared is kept.
    expect(plan({ old: none, now: { ...none, click_number: 'ZZ9001' } })).toMatchObject({ after: [], moved: false })
    expect(plan({ now: none })).toMatchObject({ after: ['C# ZZ9001'], kept: ['C# ZZ9001'] })
    // Changed back: the entry that is the job's own number again comes off, and the one it gives up goes on.
    expect(plan({ list: ['C# ZZ9001'], old: { ...none, click_number: 'ZZ9002' }, now: { ...none, click_number: 'ZZ9001' } })).toMatchObject({ after: ['C# ZZ9002'], dropped: ['C# ZZ9001'], kept: ['C# ZZ9002'] })
    // Add and remove on a job whose number already changed.
    expect(plan({ add: ['C# ZZ9000'] })).toMatchObject({ after: ['C# ZZ9000'], added: ['C# ZZ9000'], moved: true })
    expect(plan({ list: ['C# ZZ9000'], add: ['C# ZZ9000'] })).toMatchObject({ after: ['C# ZZ9000'], added: [], moved: false })
    expect(plan({ list: ['C# ZZ9000', 'HCP 550'], remove: ['C# ZZ9000'] })).toMatchObject({ after: ['HCP 550'], removed: ['C# ZZ9000'], moved: true })
    expect(priorNumbersPlan({ label: 'ZZ9001', list: [], old: none, now: none, keepOld: true, add: [], remove: ['C# ZZ9000'] })).toEqual({ ok: false, refused: "C# ZZ9000 is not among ZZ9001's prior numbers (it has none), so there is nothing to take off." })
    expect(priorNumbersPlan({ label: 'ZZ9001', list: [], old: { ...none, click_number: 'ZZ9001' }, now: { ...none, click_number: 'ZZ9001' }, keepOld: true, add: ['C# ZZ9001'], remove: [] })).toMatchObject({ ok: false, refused: expect.stringContaining('own number today') })
  })
  it('a plan that replaces a number keeps the old one, says so, and names the sheets it leaves behind', () => {
    const r = reply({ set: { click_number: 'ZZ9002' } }, row())
    expect(r.changes).toEqual([{ column: 'click_number', before: 'ZZ9001', after: 'ZZ9002' }, { column: 'prior_numbers', before: [], after: ['C# ZZ9001'] }])
    expect(r.patch).toEqual({ click_number: 'ZZ9002', prior_numbers: ['C# ZZ9001'] })
    expect(r.prior_numbers).toMatchObject({ before: [], after: ['C# ZZ9001'], keeps: expect.stringContaining('keep_old_number: false leaves it out'), sets_off: expect.stringContaining('find_job') })
    expect((r.not_done as string[]).join(' ')).toContain('plan_sub_labor')
    // Told not to keep it: the patch is the number alone, and the plan says what is lost.
    const dropped = reply({ set: { click_number: 'ZZ9002' }, keep_old_number: false }, row())
    expect(dropped.patch).toEqual({ click_number: 'ZZ9002' })
    expect(dropped.prior_numbers).toMatchObject({ after: [], not_kept: expect.stringContaining('no search for it finds this job') })
    // A plan that touches no number says nothing of the list or of sheets.
    const plain = reply({ set: { job_name: 'ZZ TEST seat walk two' } }, row({ prior_numbers: ['C# ZZ9000'] }))
    expect(plain.prior_numbers).toBeNull()
    expect(plain.patch).toEqual({ job_name: 'ZZ TEST seat walk two' })
    expect((plain.not_done as string[]).join(' ')).not.toContain('plan_sub_labor')
    // A row read before the column was selected (null) is an empty list.
    expect(reply({ set: { click_number: 'ZZ9002' } }, row({ prior_numbers: null })).patch).toEqual({ click_number: 'ZZ9002', prior_numbers: ['C# ZZ9001'] })
  })
  it('adds a prior number to a job whose number already changed, takes one off, and warns when another job wears it', () => {
    const added = reply({ prior_numbers: { add: ['C# ZZ9000'] }, reason: 'the bill went out under ZZ9000' }, row(), { 'C# ZZ9000': [] })
    expect(added.changes).toEqual([{ column: 'prior_numbers', before: [], after: ['C# ZZ9000'] }])
    expect(added.patch).toEqual({ prior_numbers: ['C# ZZ9000'] })
    expect(added.prior_numbers).toMatchObject({ adds: ['C# ZZ9000'] })
    expect(added.warnings).toBeUndefined()
    const worn = reply({ prior_numbers: { add: ['C# ZZ9000'] } }, row(), { 'C# ZZ9000': [{ id: OTHER, job_name: 'ZZ TEST other job', status: 'working', click_number: 'ZZ9000', hcp_number: '' }] })
    expect(worn.warnings).toEqual([`ZZ9000 is the number ZZ TEST other job (${OTHER}, working) wears today. A search for it will find both jobs.`])
    const off = reply({ prior_numbers: { remove: ['C# ZZ9000'] } }, row({ prior_numbers: ['C# ZZ9000'] }))
    expect(off.patch).toEqual({ prior_numbers: [] })
    expect(off.prior_numbers).toMatchObject({ before: ['C# ZZ9000'], after: [], removes: ['C# ZZ9000'] })
    // Already there, not there to take off, the job's own, and jobs not read: each in words.
    const refused = (over: Record<string, unknown>, job: JobRow, wearing?: Record<string, never[]>) => jobUpdateDryRun(up(over), { job, named: {}, lines: null, ...(wearing ? { wearing } : {}) })
    expect(refused({ prior_numbers: { add: ['C# ZZ9000'] } }, row({ prior_numbers: ['C# ZZ9000'] }), { 'C# ZZ9000': [] })).toEqual({ ok: false, refused: 'ZZ9001 already reads that way: its prior numbers already read C# ZZ9000. Nothing to apply.' })
    expect(refused({ prior_numbers: { remove: ['C# ZZ9000'] } }, row())).toMatchObject({ ok: false, refused: expect.stringContaining('nothing to take off') })
    expect(refused({ prior_numbers: { add: ['C# ZZ9001'] } }, row(), { 'C# ZZ9001': [] })).toMatchObject({ ok: false, refused: expect.stringContaining('own number today') })
    expect(refused({ prior_numbers: { add: ['C# ZZ9000'] } }, row())).toMatchObject({ ok: false, refused: expect.stringContaining('were not read') })
  })
  it('reads the jobs wearing a number it adds, and nothing more when it adds none', async () => {
    const seen: string[] = []
    const reads: JobReads = { rows: async (table, query) => { seen.push(`${table}?${query}`); return query.includes('id=eq.') ? [row()] : [] } }
    const w = await readJobUpdateWorld(reads, up({ prior_numbers: { add: ['C# ZZ9000'] } }))
    expect(seen).toEqual([
      `jobs_ledger?select=id,status,updated_at,master_user_id,${UPDATE_COLUMNS.join(',')},prior_numbers&id=eq.${JOBID}`,
      `jobs_ledger?select=id,job_name,status,click_number,hcp_number&id=neq.${JOBID}&or=(click_number.eq.%22ZZ9000%22,hcp_number.eq.%22ZZ9000%22)&limit=5`,
    ])
    expect(w.wearing).toEqual({ 'C# ZZ9000': [] })
    seen.length = 0
    expect((await readJobUpdateWorld(reads, up({ prior_numbers: { remove: ['C# ZZ9000'] } }))).wearing).toBeUndefined()
    expect(seen).toHaveLength(1)
  })
  it('the hash commits to the list as it stood, and the read back compares a list entry by entry', async () => {
    const p1 = up({ prior_numbers: { add: ['C# ZZ9000'] } })
    const a = jobUpdateDryRun(p1, { job: row(), named: {}, lines: null, wearing: { 'C# ZZ9000': [] } })
    const b = jobUpdateDryRun(p1, { job: row({ prior_numbers: ['HCP 550'] }), named: {}, lines: null, wearing: { 'C# ZZ9000': [] } })
    if (!a.ok || !b.ok) throw new Error('refused')
    expect(await planHash('plan_job_update', p1, b.reply)).not.toBe(await planHash('plan_job_update', p1, a.reply))
    expect(landedSame(['C# ZZ9000'], ['C# ZZ9000'])).toBe(true)
    expect(landedSame([], ['C# ZZ9000'])).toBe(false)
    expect(landedSame(null, [])).toBe(true)
    expect(landedSame(['C# ZZ9000', 'HCP 550'], ['HCP 550', 'C# ZZ9000'])).toBe(false)
    expect(landedSame(25, '25')).toBe(true)
    expect(landedSame(null, '')).toBe(true)
    expect(SERVER).toContain('const stuck = planned.filter((c) => row && !landedSame(row[c.column], c.after))')
  })
  it('the column and the search are the app’s own, and the server and the README say what the verb does', () => {
    expect(CATALOG_TABLES.jobs_ledger!.columns).toHaveProperty('prior_numbers')
    const SEARCH = readFileSync('supabase/migrations/20261031020000_job_prior_numbers.sql', 'utf8')
    expect(SEARCH).toContain('unnest(jl.prior_numbers)')
    expect(SERVER).toContain('keep_old_number? (false: a number set replaces is not kept as a prior number)')
    expect(README).toContain('prior_numbers: { add?, remove? }')
    expect(README).toContain('keep_old_number: false')
  })
})

describe('the number guard: an all-digit number above the office’s next one (v2.8570, punch list #293)', () => {
  const JOBID = '99999999-1111-4111-8111-111111111111'
  const row = (over: Partial<JobRow> = {}): JobRow => ({
    id: JOBID, status: 'working', updated_at: '2026-11-25T15:00:00+00:00', master_user_id: OWNER,
    job_name: 'ZZ TEST seat walk', job_address: '123 Main St, Austin TX 78701', hcp_number: '', click_number: '40', customer_id: CUSTOMER, customer_name: 'ZZ Test Customer', customer_email: 'zz@example.com', customer_phone: null, service_type_id: SERVICE,
    development_id: null, project_id: null, bid_id: null, bill_to_party: 'customer', gc_customer_id: null, google_drive_link: null, job_pictures_link: null, job_plans_link: null, account_manager_user_id: null, revenue: 1, pct_complete: 0, kind: null, prior_numbers: [],
    ...over,
  })
  const up = (over: Record<string, unknown>): JobUpdatePayload => {
    const built = jobUpdateInput('plan_job_update', { update: { job_id: JOBID, ...over } })
    if (!built.ok) throw new Error(built.error)
    return built.p
  }
  it('counts the numbers the suggestion counts: all digits once trimmed, in either column', () => {
    expect(guardedNumbers({ hcp_number: ' 550 ', click_number: '42' })).toEqual([{ column: 'hcp_number', value: '550' }, { column: 'click_number', value: '42' }])
    expect(guardedNumbers({ hcp_number: 'ZZ9001', click_number: '42-B' })).toEqual([])
    expect(guardedNumbers({ hcp_number: '', click_number: null })).toEqual([])
    // The function's own test, so the guard and the suggestion agree on what a number is.
    const SQL = readFileSync('supabase/migrations/20260619170000_next_job_number_suggestion.sql', 'utf8')
    expect(SQL).toContain("WHERE trim(COALESCE(jl.click_number, '')) ~ '^[0-9]+$'")
    expect(SQL).toContain('SELECT (COALESCE(MAX(n), 0) + 1)::text')
    expect(CATALOG_RPCS[NEXT_NUMBER_RPC]![0]).toEqual({ args: {}, returns: 'string' })
  })
  it('lets a number at or under the next one through, refuses one above it with the way out, and refuses what it could not check', () => {
    const n = (value: string) => [{ column: 'click_number' as const, value }]
    expect(numberJumpRefusal(n('42'), '42', false)).toBeNull()
    expect(numberJumpRefusal(n('7'), '42', false)).toBeNull()
    expect(numberJumpRefusal([], undefined, false)).toBeNull()
    expect(numberJumpRefusal(n('9001'), '42', true)).toBeNull()
    expect(numberJumpRefusal(n('9001'), '42', false)).toBe(
      'click_number 9001 is above 42, the next number the office would be offered. A new job\'s number is the highest all-digit number on any job plus one (next_job_number_suggestion), so this one would send every job made after it to 9002 and up. A test job takes a number with a letter in it, such as ZZ9001. If the office means this number, plan again with allow_number_jump: true.',
    )
    expect(numberJumpRefusal(n('43'), '42', false)).toContain('43 is above 42')
    // Longer than a 53-bit integer holds: compared as whole numbers.
    expect(numberJumpRefusal(n('90071992547409931'), '90071992547409930', false)).toContain('is above')
    expect(numberJumpRefusal(n('42'), undefined, false)).toContain('was not read')
    expect(numberJumpRefusal(n('42'), null, false)).toContain('allow_number_jump: true')
  })
  it('reads the suggestion over GET, and only when a plan sets an all-digit number it does not say is meant', async () => {
    const asked: string[] = []
    const reads = (answer: unknown): JobReads => ({
      rows: async (table, query) => (table === 'jobs_ledger' && query.includes('id=eq.') ? [row()] : []),
      value: async (path, query) => { asked.push(`${path}?${query}`); return answer },
    })
    expect(await readNextNumber(reads('42'))).toBe('42')
    expect(await readNextNumber(reads({ message: 'no' }))).toBeNull()
    expect(await readNextNumber({ rows: async () => [] })).toBeUndefined()
    asked.length = 0
    expect((await readNewJobWorld(reads('42'), p({ click_number: '41' }), ME)).nextNumber).toBe('42')
    expect((await readJobUpdateWorld(reads('42'), up({ set: { hcp_number: '41' } }))).nextNumber).toBe('42')
    expect(asked).toEqual(['rpc/next_job_number_suggestion?', 'rpc/next_job_number_suggestion?'])
    asked.length = 0
    expect((await readNewJobWorld(reads('42'), p({ click_number: 'ZZ9001' }), ME)).nextNumber).toBeUndefined()
    expect((await readNewJobWorld(reads('42'), p({ click_number: '9001', allow_number_jump: true }), ME)).nextNumber).toBeUndefined()
    expect((await readNewJobWorld(reads('42'), p(), ME)).nextNumber).toBeUndefined()
    expect((await readJobUpdateWorld(reads('42'), up({ set: { job_name: 'x' } }))).nextNumber).toBeUndefined()
    expect((await readJobUpdateWorld(reads('42'), up({ set: { click_number: '9001' }, allow_number_jump: true }))).nextNumber).toBeUndefined()
    expect(asked).toEqual([])
  })
  it('plan_job refuses a number above the next one, takes a lettered one, and takes the number when it is said to be meant', () => {
    expect(newJobDryRun(p({ click_number: '9001' }), world({ nextNumber: '42' }))).toMatchObject({ ok: false, refused: expect.stringContaining('such as ZZ9001') })
    expect(newJobDryRun(p({ hcp_number: '9001' }), world({ nextNumber: '42' }))).toMatchObject({ ok: false, refused: expect.stringContaining('hcp_number 9001 is above 42') })
    expect(newJobDryRun(p({ click_number: '9001' }), world())).toMatchObject({ ok: false, refused: expect.stringContaining('was not read') })
    expect(newJobDryRun(p({ click_number: '42' }), world({ nextNumber: '42' })).ok).toBe(true)
    expect(newJobDryRun(p({ click_number: 'ZZ9001' }), world()).ok).toBe(true)
    const meant = p({ click_number: '9001', allow_number_jump: true })
    expect(meant.allow_number_jump).toBe(true)
    expect(newJobDryRun(meant, world()).ok).toBe(true)
    expect(p({ allow_number_jump: 'yes' }).allow_number_jump).toBeUndefined()
  })
  it('plan_job_update guards a number it changes, never the one the job already wears', () => {
    const dry = (over: Record<string, unknown>, job: JobRow, nextNumber?: string | null) => jobUpdateDryRun(up(over), { job, named: {}, lines: null, ...(nextNumber === undefined ? {} : { nextNumber }) })
    expect(dry({ set: { click_number: '9001' } }, row(), '42')).toMatchObject({ ok: false, refused: expect.stringContaining('click_number 9001 is above 42') })
    expect(dry({ set: { click_number: '9001' } }, row())).toMatchObject({ ok: false, refused: expect.stringContaining('was not read') })
    expect(dry({ set: { click_number: '41' } }, row(), '42')).toMatchObject({ ok: true, reply: { patch: { click_number: '41', prior_numbers: ['C# 40'] } } })
    expect(dry({ set: { click_number: '9001' }, allow_number_jump: true }, row())).toMatchObject({ ok: true, reply: { patch: { click_number: '9001' } } })
    expect(dry({ set: { click_number: 'ZZ9001' } }, row())).toMatchObject({ ok: true })
    // A job that already wears a number above the run is not held for it: the name changes, the number is not touched.
    expect(dry({ set: { click_number: '9001', job_name: 'ZZ TEST seat walk two' } }, row({ click_number: '9001' }), '42')).toMatchObject({ ok: true, reply: { patch: { job_name: 'ZZ TEST seat walk two' } } })
  })
  it('the server reads the suggestion for both verbs, and its words and the README name the way out', () => {
    expect(SERVER.split("value: async (path, query) => {").length - 1).toBeGreaterThanOrEqual(2)
    expect(SERVER).toContain('is refused unless allow_number_jump is true')
    expect(README).toContain('allow_number_jump: true')
  })
})

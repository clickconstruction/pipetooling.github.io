import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { signedAgreementTestMark, signedAgreementTestRow, type SignedAgreementNamesClient } from '../../../supabase/functions/_shared/signedAgreementZz'

/** A stand-in for the service client: rows by table and id, a list of the reads made, and tables whose read fails. */
function fakeAdmin(rows: Record<string, Record<string, Record<string, unknown>>>, failing: string[] = [], throwing: string[] = []) {
  const reads: string[] = []
  const admin: SignedAgreementNamesClient = {
    from: (table) => ({
      select: () => ({
        eq: (_column, id) => ({
          maybeSingle: async () => {
            reads.push(`${table}:${id}`)
            if (throwing.includes(table)) throw new Error('the socket closed')
            if (failing.includes(table)) return { data: null, error: { message: 'permission denied' } }
            return { data: rows[table]?.[id] ?? null, error: null }
          },
        }),
      }),
    }),
  }
  return { admin, reads }
}

const PAPER = { title: 'Change order for the east wall', customer_id: 'c1', bid_id: 'b1', job_ledger_id: 'j1' }
const REAL = { customers: { c1: { name: 'Acme Builders' } }, bids: { b1: { project_name: 'Cedar Hollow Bldg C' } }, jobs_ledger: { j1: { job_name: 'Cedar Hollow' } } }

describe('the name that marks a signed paper as a ZZ Test row', () => {
  it('is its title, its customer, its bid or its job, in that order', () => {
    expect(signedAgreementTestMark({ title: 'ZZ Test estimate', customerName: 'ZZ Test Customer' })).toBe('title')
    expect(signedAgreementTestMark({ title: 'Change order for ZZ Test Customer', customerName: ' zz test customer' })).toBe('customer')
    expect(signedAgreementTestMark({ projectName: 'ZZ Test Walker Bid' })).toBe('bid')
    expect(signedAgreementTestMark({ jobName: 'ZZ TEST sink' })).toBe('job')
  })

  it('is none on a real paper, and none when the names are missing', () => {
    expect(signedAgreementTestMark({ title: 'Kitchen remodel', customerName: 'Acme Builders', projectName: 'Cedar Hollow', jobName: 'Cedar Hollow' })).toBeNull()
    expect(signedAgreementTestMark({ title: 'Pizza oven', customerName: 'Buzz Plumbing' })).toBeNull()
    expect(signedAgreementTestMark({})).toBeNull()
    expect(signedAgreementTestMark({ title: null, customerName: null, projectName: null, jobName: null })).toBeNull()
  })
})

describe('whether a signature mails nobody', () => {
  it('holds a paper whose name in hand is a ZZ name, and asks the database nothing', async () => {
    const { admin, reads } = fakeAdmin({})
    expect(await signedAgreementTestRow(admin, 'e1', { title: 'ZZ Test Walker Bid', customerName: 'Acme Builders' })).toBe('title')
    expect(await signedAgreementTestRow(admin, 'e1', { title: 'proposal', customerName: 'ZZ Test GC' })).toBe('customer')
    expect(reads).toEqual([])
  })

  it('holds a paper of a ZZ Test customer, read from the paper’s own row', async () => {
    const { admin, reads } = fakeAdmin({ estimates: { e1: PAPER }, ...REAL, customers: { c1: { name: 'ZZ Test Customer' } } })
    expect(await signedAgreementTestRow(admin, 'e1', { title: PAPER.title, customerName: null })).toBe('customer')
    expect(reads).toEqual(['estimates:e1', 'customers:c1', 'bids:b1', 'jobs_ledger:j1'])
  })

  it('holds a paper on a ZZ bid or a ZZ job', async () => {
    const onBid = fakeAdmin({ estimates: { e1: PAPER }, ...REAL, bids: { b1: { project_name: 'ZZ Test Walker Bid' } } })
    expect(await signedAgreementTestRow(onBid.admin, 'e1', {})).toBe('bid')
    const onJob = fakeAdmin({ estimates: { e1: PAPER }, ...REAL, jobs_ledger: { j1: { job_name: 'ZZ Test job' } } })
    expect(await signedAgreementTestRow(onJob.admin, 'e1', {})).toBe('job')
  })

  it('holds a paper whose saved title is a ZZ name though the title in hand was not', async () => {
    const { admin, reads } = fakeAdmin({ estimates: { e1: { ...PAPER, title: 'ZZ Test estimate' } }, ...REAL })
    expect(await signedAgreementTestRow(admin, 'e1', { title: '' })).toBe('title')
    expect(reads).toEqual(['estimates:e1'])
  })

  it('mails a real paper', async () => {
    const { admin } = fakeAdmin({ estimates: { e1: PAPER }, ...REAL })
    expect(await signedAgreementTestRow(admin, 'e1', { title: PAPER.title, customerName: null })).toBeNull()
  })

  it('mails a paper with no customer, no bid and no job, and reads none of them', async () => {
    const { admin, reads } = fakeAdmin({ estimates: { e1: { title: 'Water heater', customer_id: null, bid_id: null, job_ledger_id: null } } })
    expect(await signedAgreementTestRow(admin, 'e1')).toBeNull()
    expect(reads).toEqual(['estimates:e1'])
  })

  it('fails toward the mail: a read that fails or throws holds nothing back', async () => {
    const zz = { estimates: { e1: PAPER }, ...REAL, customers: { c1: { name: 'ZZ Test Customer' } } }
    expect(await signedAgreementTestRow(fakeAdmin(zz, ['estimates']).admin, 'e1', {})).toBeNull()
    expect(await signedAgreementTestRow(fakeAdmin(zz, [], ['estimates']).admin, 'e1', {})).toBeNull()
    expect(await signedAgreementTestRow(fakeAdmin(zz, ['customers']).admin, 'e1', {})).toBeNull()
    expect(await signedAgreementTestRow(fakeAdmin(zz, [], ['customers']).admin, 'e1', {})).toBeNull()
    expect(await signedAgreementTestRow(fakeAdmin({}).admin, 'missing', {})).toBeNull()
  })
})

// The notifier runs on Deno and imports by URL, so it is read here as text: the wiring the rule above depends on.
describe('the notifier asks before it mails', () => {
  const source = readFileSync(new URL('../../../supabase/functions/_shared/signedAgreementNotify.ts', import.meta.url), 'utf8')
  const asked = source.indexOf('await signedAgreementTestRow(admin, args.estimateId, args.email)')
  const made = source.indexOf('job = await decideAndCreateJob(')
  const key = source.indexOf("Deno.env.get('RESEND_API_KEY')")
  const send = source.indexOf('await sendEmailViaResend(')

  it('after the job is made, and before the key is read or a mail is sent', () => {
    expect(asked).toBeGreaterThan(-1)
    expect(made).toBeGreaterThan(-1)
    expect(made).toBeLessThan(asked)
    expect(asked).toBeLessThan(key)
    expect(key).toBeLessThan(send)
  })

  it('and a held paper returns with its job and no mail', () => {
    const held = source.slice(asked, key)
    expect(held).toContain('if (testMark) {')
    expect(held).toContain("event: 'signed_agreement_staff_mail_held'")
    expect(held).toContain('return { job, autoCreateOn, recipients }')
  })
})

import { describe, expect, it } from 'vitest'
import { plainSentence } from '../valuesInPlace'
import { GC_DESK_CHANGE_ORDER_WORDS, gcDeskChangeOrderLines, gcDeskCountWords, gcDeskLinesForJob, gcDeskSeatFor, type GcDeskChangeOrderRow, type GcDeskProject } from './gcDeskChangeOrders'

const NOW = new Date('2026-12-08T18:00:00Z')

const PROJECTS: GcDeskProject[] = [
  { id: 'p-a', billing_job_id: 'job-a' },
  { id: 'p-b', billing_job_id: 'job-b' },
  { id: 'p-none', billing_job_id: null },
]

function row(over: Partial<GcDeskChangeOrderRow> & { id: string }): GcDeskChangeOrderRow {
  return { project_id: 'p-a', number: 1, description: 'Owner adds a dog wash station', status: 'draft', sent_on: null, answered_on: null, days: 0, price: 18400, ...over }
}

const ROWS: GcDeskChangeOrderRow[] = [
  row({ id: 'signed', number: 1, status: 'signed', sent_on: '2026-11-20', answered_on: '2026-11-24', days: 2, price: 5200 }),
  row({ id: 'sent', number: 2, status: 'sent', sent_on: '2026-12-05', days: 6, price: 18400 }),
  row({ id: 'draft', number: 3, status: 'draft', price: '950.50', description: '  ' }),
  row({ id: 'declined', project_id: 'p-b', number: 1, status: 'declined', sent_on: '2026-11-01', answered_on: '2026-11-03', price: 9300 }),
]

const lines = (money: boolean, rows = ROWS) => gcDeskChangeOrderLines({ projects: PROJECTS, rows, money, now: NOW })

describe('gcDeskChangeOrderLines: the GC desk’s change orders, as read-only lines', () => {
  it('puts what waits on the customer first, then the desk’s own draft, then what is settled', () => {
    expect(lines(true).map((l) => l.key)).toEqual(['gc:sent', 'gc:draft', 'gc:signed', 'gc:declined'])
  })

  it('says where each stands, with its days', () => {
    const by = new Map(lines(true).map((l) => [l.key, l]))
    expect(by.get('gc:sent')).toMatchObject({ state: 'sent', stateWord: 'Sent', tone: 'theirs', days: 6, jobId: 'job-a', number: 2, what: 'Owner adds a dog wash station' })
    expect(plainSentence(by.get('gc:sent')!.detail)).toBe('3 days ago · signs in the portal · +6 days')
    expect(plainSentence(by.get('gc:draft')!.detail)).toBe('not sent yet')
    expect(by.get('gc:draft')).toMatchObject({ stateWord: 'Draft', tone: 'ours', days: null, what: 'Change order' })
    expect(plainSentence(by.get('gc:signed')!.detail)).toBe('Nov 24 · +2 days')
    expect(by.get('gc:signed')).toMatchObject({ stateWord: 'Signed', tone: 'done' })
    expect(plainSentence(by.get('gc:declined')!.detail)).toBe('Nov 3')
    expect(by.get('gc:declined')).toMatchObject({ stateWord: 'Declined', tone: 'dead', jobId: 'job-b' })
  })

  it('gives the money team the price and the Change orders window', () => {
    const by = new Map(lines(true).map((l) => [l.key, l]))
    expect(by.get('gc:sent')).toMatchObject({ priceCents: 1840000, href: '/gc?changes=p-a' })
    expect(by.get('gc:draft')!.priceCents).toBe(95050)
    expect(by.get('gc:declined')!.href).toBe('/gc?changes=p-b')
  })

  it('gives the rest of the office the rows with no price, and the project as the door', () => {
    const office = lines(false)
    expect(office).toHaveLength(4)
    expect(office.every((l) => l.priceCents === null)).toBe(true)
    expect(office[0]!.href).toBe('/gc?focus=p-a')
  })

  it('reads the office view’s row, which has no price at all', () => {
    const { price: _price, ...viewRow } = ROWS[1]!
    expect(lines(true, [viewRow])[0]).toMatchObject({ key: 'gc:sent', priceCents: null })
  })

  it('leaves out a row on a project that bills none of the jobs, a row twice, and a state the app does not know', () => {
    const odd = [row({ id: 'elsewhere', project_id: 'p-none' }), row({ id: 'other', project_id: 'p-zzz' }), row({ id: 'sent', status: 'sent', sent_on: '2026-12-08' }), row({ id: 'sent', status: 'sent', sent_on: '2026-12-08' }), row({ id: 'odd', status: 'void' }), row({ id: null as unknown as string })]
    const got = lines(true, odd)
    expect(got.map((l) => l.key)).toEqual(['gc:sent'])
    expect(plainSentence(got[0]!.detail)).toBe('today · signs in the portal')
  })

  it('says one day ago in the singular', () => {
    expect(plainSentence(lines(true, [row({ id: 'y', status: 'sent', sent_on: '2026-12-07', days: 1 })])[0]!.detail)).toBe('1 day ago · signs in the portal · +1 day')
  })
})

describe('the group’s helpers', () => {
  it('keeps one job’s lines', () => {
    expect(gcDeskLinesForJob(lines(true), 'job-b').map((l) => l.key)).toEqual(['gc:declined'])
    expect(gcDeskLinesForJob(lines(true), 'job-x')).toEqual([])
  })
  it('counts them in words, and says nothing with none', () => {
    expect(gcDeskCountWords(2)).toBe('2 on the GC desk')
    expect(gcDeskCountWords(0)).toBeNull()
  })
  it('names the group and its door', () => {
    expect(GC_DESK_CHANGE_ORDER_WORDS.group).toBe('From the GC desk')
    expect(GC_DESK_CHANGE_ORDER_WORDS.door).toBe('GC desk ›')
  })
  it('seats the money team, the rest of the GC office, and nobody else', () => {
    expect(gcDeskSeatFor('dev')).toBe('money')
    expect(gcDeskSeatFor('master_technician')).toBe('money')
    expect(gcDeskSeatFor('controller')).toBe('money')
    expect(gcDeskSeatFor('assistant')).toBe('office')
    expect(gcDeskSeatFor('estimator')).toBe('office')
    expect(gcDeskSeatFor('subcontractor')).toBeNull()
    expect(gcDeskSeatFor(null)).toBeNull()
  })
})

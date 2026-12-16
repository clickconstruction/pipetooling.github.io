import { describe, expect, it } from 'vitest'
import {
  DELIVERY_SHORT_TEMPLATE,
  deliveryShortIdOf,
  deliveryShortPush,
  officeToTell,
  orderLoadName,
  tellOfDeliveryShort,
} from '../../../supabase/functions/_shared/deliveryShortTell'
import { heldKind } from '../messages/whatWaited'

/**
 * The office told of a short load (punch list #502, call 502-P4), run over canned tables. Tue Dec 8, 2026, 2:13 PM in
 * Chicago, inside everyone's hours. Hector took the load in. Dana and Marcus are the office. Nothing here is a real row.
 */
const NOW = new Date(Date.UTC(2026, 11, 8, 20, 13))
const A = '00000000-0000-4000-8000-0000000000a1'
const W = '00000000-0000-4000-8000-0000000000a2'
const ALL = '00000000-0000-4000-8000-0000000000a3'

type Row = Record<string, unknown>

type Bed = { delivery_arrivals: Row[]; jobs_ledger: Row[]; bid_procurement_items: Row[]; gc_schedule_waits: Row[]; users: Row[]; user_push_hours: Row[] }

const tables = (): Bed => ({
  delivery_arrivals: [
    { id: A, source: 'order', wait_id: null, line_ids: ['l1', 'l2'], job_id: 'job-1', answer: 'short', missing: '2 boxes of  elbows', by_user: 'u-hector', by_name: 'Hector Ruiz', office_told_at: null },
    { id: W, source: 'wait', wait_id: 'w1', line_ids: [], job_id: 'job-1', answer: 'short', missing: null, by_user: 'u-hector', by_name: 'Hector Ruiz', office_told_at: null },
    { id: ALL, source: 'order', wait_id: null, line_ids: ['l1'], job_id: 'job-1', answer: 'all', missing: null, by_user: 'u-hector', by_name: 'Hector Ruiz', office_told_at: null },
  ],
  jobs_ledger: [{ id: 'job-1', job_name: 'Cedar Hollow Lofts' }],
  bid_procurement_items: [
    { id: 'l1', label: 'Water heaters', tag: null, po_ref: 'PO-7', sort_order: 1 },
    { id: 'l2', label: '', tag: 'WH-2', po_ref: ' po-7', sort_order: 2 },
  ],
  gc_schedule_waits: [{ id: 'w1', title: 'No-hub couplings' }],
  users: [
    { id: 'u-dana', role: 'assistant', archived_at: null, is_digital_twin: false },
    { id: 'u-marcus', role: 'master_technician', archived_at: null, is_digital_twin: false },
    { id: 'u-gone', role: 'assistant', archived_at: '2026-11-01T15:00:00Z', is_digital_twin: false },
    { id: 'u-robot', role: 'assistant', archived_at: null, is_digital_twin: true },
    { id: 'u-hector', role: 'helpers', archived_at: null, is_digital_twin: false },
    { id: 'u-pat', role: 'primary', archived_at: null, is_digital_twin: false },
  ],
  user_push_hours: [],
})

/** The part of the client the tell uses, over rows it may change. */
function canned(t: Bed = tables()) {
  const history: Row[] = []
  const from = (name: string) => {
    let rows = [...((t as unknown as Record<string, Row[] | undefined>)[name] ?? [])]
    let patch: Row | null = null
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = {
      select: () => q,
      order: () => q,
      eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
      is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
      in: (c: string, vs: unknown[]) => ((rows = rows.filter((r) => vs.includes(r[c]))), q),
      update: (p: Row) => ((patch = p), q),
      insert: async (r: Row[]) => (history.push(...r), { error: null }),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      then: (resolve: (v: { data: Row[]; error: null }) => unknown) => {
        if (patch) for (const r of rows) Object.assign(r, patch)
        return Promise.resolve(resolve({ data: rows, error: null }))
      },
    }
    return q
  }
  return { admin: { from }, history, t }
}

const pushes = () => {
  const sent: { userId: string; payload: { title: string; body: string; url: string; tag: string } }[] = []
  return { sent, sendTo: async (userId: string, payload: string) => (sent.push({ userId, payload: JSON.parse(payload) }), 1) }
}

describe('the ask', () => {
  it('names an arrival by its id, and nothing else reads as one', () => {
    expect(deliveryShortIdOf({ kind: 'delivery_short', id: ` ${A} ` })).toBe(A)
    for (const body of [null, [], 'x', {}, { id: 7 }, { id: 'not-an-id' }]) expect(deliveryShortIdOf(body)).toBeNull()
  })
})

describe('the words', () => {
  it('names an order load by its first words and its one number', () => {
    expect(orderLoadName([{ label: 'Water heaters', po_ref: 'PO-7' }, { label: '', tag: 'WH-2', po_ref: ' po-7' }])).toBe('Water heaters and 1 more, order PO-7')
    expect(orderLoadName([{ label: '', tag: 'LAV-1', po_ref: '' }])).toBe('LAV-1')
    expect(orderLoadName([{ label: 'A', po_ref: 'PO-1' }, { label: 'B', po_ref: 'PO-2' }])).toBe('A and 1 more')
    expect(orderLoadName([{ label: '', tag: '', po_ref: 'PO-9' }])).toBe('Order PO-9')
    expect(orderLoadName([])).toBe('')
  })

  it('says the job, the load, what is missing and who took it in', () => {
    const push = deliveryShortPush({ arrivalId: A, job: 'Cedar Hollow Lofts', load: 'Water heaters, order PO-7', missing: '2 boxes of elbows', by: 'Hector Ruiz' })
    expect(push.title).toBe('A load came short')
    expect(push.body).toBe('Cedar Hollow Lofts: Water heaters, order PO-7. Missing: 2 boxes of elbows. Hector Ruiz took it in.')
    expect(push.url).toBe('/materials?tab=deliveries')
    expect(push.tag).toBe(`delivery-short-${A}`)
  })

  it('says so when nothing was said, and leaves out a name it does not have', () => {
    expect(deliveryShortPush({ arrivalId: A, job: '', load: '', missing: '', by: '' }).body).toBe('What is missing was not said.')
  })

  it('has its words in While you were off', () => {
    expect(heldKind(DELIVERY_SHORT_TEMPLATE)).toBe('short delivery')
  })
})

describe('who is the office', () => {
  it('is the office roles still with us, people only, and never the one who pressed', () => {
    const users = tables().users
    expect(officeToTell(users, 'u-hector')).toEqual(['u-dana', 'u-marcus'])
    expect(officeToTell(users, 'u-dana')).toEqual(['u-marcus'])
  })
})

describe('the tell', () => {
  it('pushes the office once, with the words read from the rows', async () => {
    const { admin, history, t } = canned()
    const p = pushes()
    const answer = await tellOfDeliveryShort(admin, A, 'u-hector', p.sendTo, { now: NOW })
    expect(answer).toEqual({ success: true, told: 2, pushed: 2, held: 0, already: false })
    expect(p.sent.map((s) => s.userId)).toEqual(['u-dana', 'u-marcus'])
    expect(p.sent[0]?.payload.body).toBe('Cedar Hollow Lofts: Water heaters and 1 more, order PO-7. Missing: 2 boxes of elbows. Hector Ruiz took it in.')
    expect(t.delivery_arrivals[0]?.office_told_at).toBe(NOW.toISOString())
    expect(history.every((r) => r.template_type === DELIVERY_SHORT_TEMPLATE)).toBe(true)

    const again = await tellOfDeliveryShort(admin, A, 'u-hector', p.sendTo, { now: NOW })
    expect(again).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: true })
    expect(p.sent).toHaveLength(2)
  })

  it('names a wait by its title', async () => {
    const { admin } = canned()
    const p = pushes()
    await tellOfDeliveryShort(admin, W, 'u-hector', p.sendTo, { now: NOW })
    expect(p.sent[0]?.payload.body).toBe('Cedar Hollow Lofts: No-hub couplings. What is missing was not said. Hector Ruiz took it in.')
  })

  it('holds a person outside their hours and counts them told', async () => {
    const { admin } = canned()
    const p = pushes()
    const night = new Date(Date.UTC(2026, 11, 9, 5, 0))
    const answer = await tellOfDeliveryShort(admin, A, 'u-hector', p.sendTo, { now: night })
    expect(answer).toEqual({ success: true, told: 2, pushed: 0, held: 2, already: false })
    expect(p.sent).toHaveLength(0)
  })

  it('refuses anyone but the person who pressed, a load that is all in, and an arrival it cannot find', async () => {
    const { admin, t } = canned()
    const p = pushes()
    expect(await tellOfDeliveryShort(admin, A, 'u-dana', p.sendTo, { now: NOW })).toEqual({ error: 'The person who took the delivery in tells the office.', status: 403 })
    expect(await tellOfDeliveryShort(admin, A, null, p.sendTo, { now: NOW })).toMatchObject({ status: 403 })
    expect(await tellOfDeliveryShort(admin, ALL, 'u-hector', p.sendTo, { now: NOW })).toEqual({ error: 'Only a load that came short is told to the office.', status: 409 })
    expect(await tellOfDeliveryShort(admin, '00000000-0000-4000-8000-0000000000ff', 'u-hector', p.sendTo, { now: NOW })).toMatchObject({ status: 404 })
    expect(p.sent).toHaveLength(0)
    expect(t.delivery_arrivals.every((r) => r.office_told_at === null)).toBe(true)
  })

  it('tells nobody when the office is nobody else', async () => {
    const t = tables()
    t.users = t.users.filter((u) => u.id === 'u-hector')
    const { admin } = canned(t)
    const p = pushes()
    expect(await tellOfDeliveryShort(admin, A, 'u-hector', p.sendTo, { now: NOW })).toEqual({ success: true, told: 0, pushed: 0, held: 0, already: false })
  })
})

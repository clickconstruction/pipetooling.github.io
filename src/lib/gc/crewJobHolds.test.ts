/**
 * Punch list #507, PR 3b: what an unsigned change order holds on our own crew's job, as the Job Mode card says it.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { onThisJobNowParts } from '../jobChanges/changeReceiptLines'
import { CREW_HOLDS_STALE_MS, crewHoldPart, crewHoldsAreStale, crewJobHoldsFromRows } from './crewJobHolds'
import { changeOrderHoldCrewWords } from './holdCrewWords'
import { quickEstimateSplitChangeDescription } from '../quickEstimate'

const JOB = 'job-1'

describe('the work on hold on our own crew’s job (punch list #507, PR 3b)', () => {
  it('keeps the whole rows for this job, and nothing the function did not mean to say', () => {
    const rows = [
      { job_id: JOB, status: 'sent', description: 'Two added hose bibs' },
      { job_id: JOB, status: 'draft', description: 'Move the cleanout' },
      { job_id: 'job-2', status: 'sent', description: 'Another job’s change' },
      { job_id: JOB, status: 'signed', description: 'Signed already' },
      { job_id: JOB, status: 'sent', description: null },
      null,
      'a row',
    ]
    expect(crewJobHoldsFromRows(rows, JOB)).toEqual([
      { status: 'sent', description: 'Two added hose bibs' },
      { status: 'draft', description: 'Move the cleanout' },
      { status: 'sent', description: '' },
    ])
    expect(crewJobHoldsFromRows(null, JOB)).toEqual([])
    expect(crewJobHoldsFromRows({ job_id: JOB }, JOB)).toEqual([])
  })

  it('carries only whose move it is and the added work, whatever else a row holds', () => {
    // A row with a price, a number or a name on it would be a fault in the function. None of it is kept.
    const kept = crewJobHoldsFromRows([{ job_id: JOB, status: 'sent', description: 'Two added hose bibs', price: 2250.75, cost: 1875.5, number: 47, customer: 'Cibolo Creek Partners' }], JOB)
    expect(Object.keys(kept[0]!).sort()).toEqual(['description', 'status'])
    const said = JSON.stringify(kept) + kept.map((h) => changeOrderHoldCrewWords(h)).join(' ')
    for (const never of ['2250', '1875', '47', 'Cibolo', '$']) expect(said).not.toContain(never)
  })

  it('says it once on the card’s line, after the other parts, and nothing with no hold', () => {
    const one = crewJobHoldsFromRows([{ job_id: JOB, status: 'sent', description: 'Two added hose bibs' }], JOB)
    expect(crewHoldPart(one)).toBe('added work on hold')
    expect(crewHoldPart([...one, ...one])).toBe('added work on hold')
    expect(crewHoldPart([])).toBeNull()
    expect(onThisJobNowParts(['2 changes', null, crewHoldPart(one)])).toEqual(['2 changes', 'added work on hold'])
  })

  it('says each hold in the words a trade’s look-ahead says', () => {
    expect(changeOrderHoldCrewWords({ status: 'sent', description: 'Two added hose bibs' })).toBe("Waits on the customer's signature: Two added hose bibs. Do not start the added work.")
    expect(changeOrderHoldCrewWords({ status: 'draft', description: 'Move the cleanout' })).toBe('Waits on a change order we have not sent yet: Move the cleanout. Do not start the added work.')
  })

  it('reads again once a read is five minutes old', () => {
    expect(crewHoldsAreStale(null, 1000)).toBe(true)
    expect(crewHoldsAreStale(1000, 1000 + CREW_HOLDS_STALE_MS - 1)).toBe(false)
    expect(crewHoldsAreStale(1000, 1000 + CREW_HOLDS_STALE_MS)).toBe(true)
  })

  it('is answered by a function that says its own seals, since no row policy runs inside it', () => {
    const sql = readFileSync('supabase/migrations/20261210131700_gc_crew_job_holds.sql', 'utf8')
    const body = sql.slice(sql.indexOf('AS $fn$'), sql.indexOf('$fn$;'))
    expect(sql.startsWith("SET lock_timeout = '3s';")).toBe(true)
    expect(sql).toContain('SECURITY DEFINER')
    for (const seal of ['(SELECT auth.uid()) IS NOT NULL', 'NOT public.is_digital_twin()', 'NOT public.caller_is_archived()', 'public.can_read_job_activity(k.job_ledger_id, false)']) expect(body).toContain(seal)
    // Whose move it is and the added work, and no other column of the change order.
    expect(body.match(/co\.[a-z_]+/g)?.filter((c, at, all) => all.indexOf(c) === at).sort()).toEqual(['co.description', 'co.id', 'co.number', 'co.status'])
    expect(sql).toContain('RETURNS TABLE (job_id uuid, status text, description text)')
  })
})

describe('a change order written for one of our own jobs (punch list #507, call 5)', () => {
  const file = readdirSync('supabase/migrations').find((f) => f.endsWith('_crew_job_holds_own_change_orders.sql'))
  const sql = readFileSync(`supabase/migrations/${file}`, 'utf8')
  const body = sql.slice(sql.indexOf('AS $fn$'), sql.indexOf('$fn$;'))
  const [gcLeg, ownLeg] = body.split('UNION ALL') as [string, string]

  it('is a second leg of the same function, with the same answers and the four gates said again', () => {
    expect(sql.startsWith("SET lock_timeout = '3s';")).toBe(true)
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.gc_crew_job_holds(p_job_ids uuid[])')
    expect(sql).toContain('RETURNS TABLE (job_id uuid, status text, description text)')
    expect(sql).toContain('SECURITY DEFINER')
    expect(body.split('UNION ALL')).toHaveLength(2)
    for (const seal of ['(SELECT auth.uid()) IS NOT NULL', 'NOT public.is_digital_twin()', 'NOT public.caller_is_archived()']) {
      expect(gcLeg).toContain(seal)
      expect(ownLeg).toContain(seal)
    }
    expect(gcLeg).toContain('public.can_read_job_activity(k.job_ledger_id, false)')
    expect(ownLeg).toContain('public.can_read_job_activity(e.contract_job_id, false)')
    // The GC leg still lets go of a change order the office let start.
    expect(gcLeg).toContain('gc_change_order_hold_lifts')
  })

  it('holds for an unsigned one that names the job, and reads no money column into its answer', () => {
    expect(ownLeg).toContain("e.doc_kind = 'change_order'")
    expect(ownLeg).toContain('e.contract_job_id = ANY (COALESCE(p_job_ids, ARRAY[]::uuid[]))')
    // Signed, declined and replaced are other statuses: each lifts the hold with nothing to press.
    expect(ownLeg).toContain("e.status::text IN ('draft', 'sent')")
    // A line that adds money, or a field write-up handed over that nobody has priced yet.
    expect(ownLeg).toContain('m.adds_money')
    expect(ownLeg).toContain('e.field_write_up IS NOT NULL AND e.sent_to_dispatch_at IS NOT NULL AND NOT m.priced')
    // Every column of the row it reads. No title, total, customer, number of its own in the answer, or note.
    const columns = ownLeg.match(/\be\.[a-z_]+/g)?.filter((c, at, all) => all.indexOf(c) === at).sort()
    expect(columns).toEqual(['e.change_order_fields', 'e.contract_job_id', 'e.doc_kind', 'e.estimate_number', 'e.field_write_up', 'e.id', 'e.line_items_snapshot', 'e.sent_to_dispatch_at', 'e.status'])
    // The three answers are the job, the status and the typed words. The number and the id only order the rows.
    expect(body.slice(0, body.indexOf('FROM ('))).toContain('SELECT x.job_id, x.status, x.description')
  })

  it('answers what the person typed, as the wizard’s own reader splits it, and the card says a draft is ours to send', () => {
    // The function leaves out the same two paragraphs this reader does, and joins the rest with a space.
    expect(ownLeg).toContain("p.t LIKE 'Job: %'")
    expect(ownLeg).toContain("p.t LIKE 'Phone: %'")
    expect(ownLeg).toContain("string_agg(p.t, ' ' ORDER BY p.ord)")
    const typed = quickEstimateSplitChangeDescription('Job: HCP 1 — X (addr)\n\nPhone: 555-0100\n\nTwo added hose bibs.\n\nBehind the garage.').description.replace(/\n\n/g, ' ')
    expect(typed).toBe('Two added hose bibs. Behind the garage.')
    const said = changeOrderHoldCrewWords({ status: 'draft', description: typed })
    expect(said).toBe('Waits on a change order we have not sent yet: Two added hose bibs. Behind the garage. Do not start the added work.')
    for (const never of ['Job:', 'Phone', '555', '$']) expect(said).not.toContain(never)
  })
})

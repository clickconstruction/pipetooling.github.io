import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BENCH_REMOVE_CONFIRM, BENCH_REMOVE_LEAVES, BENCH_REMOVE_PRESS, BENCH_REMOVE_UNLESS, BenchRemoveRefused, benchRemoveConfirmWords, benchRemoveHold, canRemoveFromBench } from './benchRemove'
import type { Partner } from './types'

/** A company just added from Prospects: the row, its contact, nothing else. */
function fresh(over: Partial<Partner> = {}): Partner {
  return {
    id: 'zz',
    company: 'ZZ Test Sprinkler Co',
    contact: 'Pat Test',
    trades: ['Fire sprinkler'],
    base: null,
    maxMiles: null,
    msa: 'none',
    msaSignedOn: null,
    coiExpires: null,
    w9: false,
    invited: 0,
    bids: 0,
    won: 0,
    promisesMade: 0,
    promisesKept: 0,
    vetting: { status: 'new' },
    ...over,
  }
}

describe('benchRemoveHold · v2.6749 (punch list #153)', () => {
  it('a company with no history may go: new to us with no form is not history', () => {
    expect(benchRemoveHold(fresh())).toBeNull()
    expect(canRemoveFromBench(fresh())).toBe(true)
    // A company we know (no vetting record) with nothing else may go too.
    const { vetting: _v, ...known } = fresh()
    expect(benchRemoveHold(known as Partner)).toBeNull()
  })

  it('the card’s four: a work order, a quote, an ask or a logged contact holds it, the heaviest named first', () => {
    expect(benchRemoveHold(fresh({ invited: 1 }))).toBe('They were asked to quote.')
    expect(benchRemoveHold(fresh({ invited: 2, bids: 1 }))).toBe('They quoted for us.')
    expect(benchRemoveHold(fresh({ invited: 2, bids: 1, won: 1 }))).toBe('They hold a work order with us.')
    expect(benchRemoveHold(fresh({ contacts: [{ on: '2026-11-08', by: 'Rosa', note: 'Met at the pre-bid.' }] }))).toBe('A contact is logged on them.')
    expect(canRemoveFromBench(fresh({ invited: 1 }))).toBe(false)
  })

  it('the rest of a record holds it too: a promise, papers either way, an opened portal, their form', () => {
    expect(benchRemoveHold(fresh({ promisesMade: 1 }))).toBe('They gave us a promise.')
    expect(benchRemoveHold(fresh({ msa: 'sent' }))).toBe('Papers went to them or came in.')
    expect(benchRemoveHold(fresh({ msaSentOn: '2026-11-01' }))).toBe('Papers went to them or came in.')
    expect(benchRemoveHold(fresh({ w9: true }))).toBe('Papers went to them or came in.')
    expect(benchRemoveHold(fresh({ w9SentOn: '2026-11-01' }))).toBe('Papers went to them or came in.')
    expect(benchRemoveHold(fresh({ coiExpires: '2027-06-30' }))).toBe('Papers went to them or came in.')
    expect(benchRemoveHold(fresh({ coiReceived: { id: 'f1', sentOn: '2026-11-01', expires: null } }))).toBe('Papers went to them or came in.')
    expect(benchRemoveHold(fresh({ portalOpenedOn: '2026-11-02' }))).toBe('They opened their portal.')
    expect(benchRemoveHold(fresh({ vetting: { status: 'new', form: { license: 'TX 1', insurance: '', yearsInBusiness: 3, references: '', pastJobs: '', sentOn: '2026-11-03' } } }))).toBe('They sent us their form.')
  })

  it('the press and the confirm name the act; the confirm says where a Prospects sub goes', () => {
    expect(BENCH_REMOVE_PRESS).toBe('Remove from the bench…')
    expect(BENCH_REMOVE_CONFIRM).toBe('Remove from the bench')
    const own = benchRemoveConfirmWords('Alamo Sprinkler Co', false)
    expect(own.title).toBe('Remove Alamo Sprinkler Co from the bench?')
    // Finding 338: the confirm says what this screen checked, names the three things only the server sees, and no
    // longer promises that the row leaves.
    expect(own.message).toBe('Alamo Sprinkler Co has no quote, no ask, no work order and no contact logged. Their row leaves Trade partners unless we emailed them, they sent a file or they have a Messages thread. If one of those holds them, the row stays and says why.')
    expect(own.message).toContain(BENCH_REMOVE_UNLESS)
    expect(own.message).not.toMatch(/Their row leaves Trade partners\./)
    expect(own.confirmLabel).toBe('Remove from the bench')
    const sub = benchRemoveConfirmWords('Alamo Sprinkler Co', true)
    expect(sub.message.endsWith(' Their card goes back on Prospects → Subs to call again.')).toBe(true)
    // Plain words: no sentence over 20 words, none joined by a dash or a semicolon.
    for (const s of sub.message.split(/(?<=\.)\s+/)) {
      expect(s.split(/\s+/).length).toBeLessThanOrEqual(20)
      expect(s).not.toMatch(/[;—]/)
    }
  })
})

describe('a refused remove (finding 338)', () => {
  it('carries the function’s own sentence and nothing in front of it', () => {
    const refusal = new BenchRemoveRefused('ZZ Test Walk Co stays on the bench, since we emailed them.')
    expect(refusal).toBeInstanceOf(Error)
    expect(refusal.name).toBe('BenchRemoveRefused')
    expect(refusal.message).toBe('ZZ Test Walk Co stays on the bench, since we emailed them.')
  })
})

describe('the list reads the function’s own hold (finding 338, part 3)', () => {
  it('the press shows exactly where the function would take the company, whatever the screen counts', () => {
    // The walk’s case: nothing on the row, and the function holds the company for an email we sent.
    expect(canRemoveFromBench(fresh(), 'we emailed them')).toBe(false)
    expect(canRemoveFromBench(fresh(), 'they sent us a file from their portal')).toBe(false)
    expect(canRemoveFromBench(fresh(), 'they have a Messages thread')).toBe(false)
    // The function holds nothing: the press shows.
    expect(canRemoveFromBench(fresh(), null)).toBe(true)
    // The function is the rule. A row the screen would count as history still shows the press where the function holds nothing.
    expect(canRemoveFromBench(fresh({ invited: 1 }), null)).toBe(true)
  })

  it('with no answer from the read, the screen’s own count decides as before', () => {
    expect(canRemoveFromBench(fresh(), undefined)).toBe(true)
    expect(canRemoveFromBench(fresh({ invited: 1 }), undefined)).toBe(false)
    expect(canRemoveFromBench(fresh({ invited: 1 }))).toBe(false)
  })

  it('the confirm promises again once the hold was read, and keeps its warning when it was not', () => {
    const read = benchRemoveConfirmWords('Alamo Sprinkler Co', false, true)
    expect(read.message).toBe('Alamo Sprinkler Co has no quote, no ask, no work order and no contact logged. Their row leaves Trade partners.')
    expect(read.message).toContain(BENCH_REMOVE_LEAVES)
    expect(read.message).not.toContain('unless')
    expect(benchRemoveConfirmWords('Alamo Sprinkler Co', true, true).message).toBe(
      'Alamo Sprinkler Co has no quote, no ask, no work order and no contact logged. Their row leaves Trade partners. Their card goes back on Prospects → Subs to call again.',
    )
    expect(benchRemoveConfirmWords('Alamo Sprinkler Co', false, false).message).toContain(BENCH_REMOVE_UNLESS)
  })

  it('the hold the list reads is the one the remove reads: gc_bench_holds and gc_remove_bench_company both call gc_bench_company_hold', () => {
    const dir = join(process.cwd(), 'supabase/migrations')
    const sql = readFileSync(join(dir, '20261127165916_gc_bench_one_hold.sql'), 'utf8')
    const body = (name: string) => {
      const from = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`)
      expect(from).toBeGreaterThan(-1)
      return sql.slice(from, sql.indexOf('$$;', from))
    }
    expect(body('gc_bench_holds')).toContain('public.gc_bench_company_hold(c.id)')
    expect(body('gc_remove_bench_company')).toContain('public.gc_bench_company_hold(p_company_id)')
    // No later migration restates the list’s read with another rule.
    const later = readdirSync(dir).filter((f) => f.endsWith('.sql') && f > '20261127165916_gc_bench_one_hold.sql' && readFileSync(join(dir, f), 'utf8').includes('FUNCTION public.gc_bench_holds('))
    expect(later).toEqual([])
  })
})

describe('gc_remove_bench_company · the words of its refusals (v2.8491)', () => {
  /** The function as the newest migration that defines it wrote it: the one the database runs once pushed. */
  const dir = join(process.cwd(), 'supabase', 'migrations')
  const newest = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) => readFileSync(join(dir, f), 'utf8').includes('CREATE OR REPLACE FUNCTION public.gc_remove_bench_company'))
    .pop()
  const sql = newest ? readFileSync(join(dir, newest), 'utf8') : ''
  const body = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.gc_remove_bench_company'))

  it('an email we sent is said as ours, never as words the company wrote', () => {
    expect(newest).toBeTruthy()
    // gc_trade_messages holds every email we sent to a trade company. Nothing a company writes lands there.
    expect(body).toMatch(/FROM public\.gc_trade_messages m WHERE m\.company_id = p_company_id\) THEN 'we emailed them'/)
    expect(body).not.toContain('wrote to us')
    expect(body).toContain("RAISE EXCEPTION '% stays on the bench, since %.', v_name, v_hold")
  })

  it('keeps every other reason and their order', () => {
    const reasons = [...body.matchAll(/THEN '([^']+)'/g)].map((m) => m[1])
    expect(reasons).toEqual([
      'they hold a work order with us',
      'they were asked to quote',
      'a contact is logged on them',
      'they gave us a promise',
      'papers went to them or came in',
      'they sent us a file from their portal',
      'we emailed them',
      'they have a Messages thread',
      'they sent us their form',
      'they opened their portal',
      'they have a record on a job',
    ])
  })
})

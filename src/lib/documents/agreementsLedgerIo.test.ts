import { beforeEach, describe, expect, it, vi } from 'vitest'

/** What the view answers, and every call each read made on its query, in order. */
const db = vi.hoisted(() => ({
  answer: { data: [] as unknown, error: null as unknown, count: null as number | null },
  /** Answers to hand out first, one a read, before `answer`: a view that refuses once and then reads. */
  first: [] as Array<{ data: unknown; error: unknown; count: number | null }>,
  throws: false,
  reads: [] as Array<{ table: string; calls: Array<[string, unknown[]]> }>,
}))

vi.mock('../supabase', () => {
  const builder = (table: string) => {
    const read = { table, calls: [] as Array<[string, unknown[]]> }
    db.reads.push(read)
    const b: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_t, op: string) => {
          if (op === 'then') {
            return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
              (db.throws ? Promise.reject(new Error('network down')) : Promise.resolve(db.first.shift() ?? db.answer)).then(resolve, reject)
          }
          return (...args: unknown[]) => {
            read.calls.push([op, args])
            return b
          }
        },
      },
    )
    return b
  }
  return { supabase: { from: (table: string) => builder(table) } }
})

import { AGREEMENTS_SELECT, AGREEMENTS_SELECT_BEFORE_PRINT } from './agreementsLedger'
import { errorKindOf } from '../../utils/errorHandling'
import { OFFLINE_READ_MESSAGE, offlineRecoveryState, recoveryFailureFromError } from '../offlineRecoveryState'
import { AGREEMENTS_VIEW, countAgreementsNotSent, countAgreementsWaiting, countAgreementsWaitingOrThrow, readAgreementsWaitingAge, forgetAgreementsViewPrint, forgetPapersEmailFailed, readAgreements, readPaperSendMarks, readPapersWhoseEmailDidNotGo } from './agreementsLedgerIo'

const calls = () => db.reads[db.reads.length - 1]?.calls ?? []
const ops = () => calls().map(([op]) => op)

beforeEach(() => {
  db.answer = { data: [], error: null, count: null }
  db.throws = false
  db.first = []
  db.reads.length = 0
  forgetAgreementsViewPrint()
  forgetPapersEmailFailed()
})

describe('readAgreements', () => {
  it('reads the view newest first, a page at a time, with the default state and no kind filter', async () => {
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(db.reads[0]?.table).toBe(AGREEMENTS_VIEW)
    expect(calls()).toEqual([
      ['select', [AGREEMENTS_SELECT]],
      ['in', ['state', ['waiting', 'signed']]],
      ['order', ['at', { ascending: false }]],
      ['order', ['id', { ascending: false }]],
      ['limit', [100]],
    ])
  })

  it('asks the database for a kind chip’s kinds and a state chip’s state', async () => {
    await readAgreements({ kind: 'jobs', state: 'ended', typed: '', limit: 100 })
    expect(calls().slice(1, 3)).toEqual([
      ['in', ['kind', ['job_contract', 'their_paper']]],
      ['in', ['state', ['ended']]],
    ])
  })

  it('asks for an estimator’s kinds under their chips, and for no kind under a chip they do not have', async () => {
    await readAgreements({ kind: 'outside', state: 'live', typed: '', limit: 100, reader: 'estimator' })
    expect(calls()[1]).toEqual(['in', ['kind', ['customer_agreement', 'supply_house_agreement', 'trade_agreement', 'company_agreement']]])
    await readAgreements({ kind: 'people', state: 'live', typed: '', limit: 100, reader: 'estimator' })
    expect(calls()[1]).toEqual(['in', ['kind', []]])
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100, reader: 'estimator' })
    expect(calls().filter(([op, args]) => op === 'in' && args[0] === 'kind')).toEqual([])
  })

  it('asks for every state under the Search tab', async () => {
    await readAgreements({ kind: 'all', state: 'any', typed: 'pierce', limit: 100 })
    expect(calls()).toEqual([
      ['select', [AGREEMENTS_SELECT]],
      ['ilike', ['find_text', '*pierce*']],
      ['order', ['at', { ascending: false }]],
      ['order', ['id', { ascending: false }]],
      ['limit', [100]],
    ])
  })

  it('asks for every typed word in find_text, and nothing under two letters', async () => {
    await readAgreements({ kind: 'all', state: 'live', typed: 'Cedar  J2391', limit: 100 })
    expect(calls().filter(([op]) => op === 'ilike')).toEqual([
      ['ilike', ['find_text', '*cedar*']],
      ['ilike', ['find_text', '*j2391*']],
    ])
    await readAgreements({ kind: 'all', state: 'live', typed: 'c', limit: 100 })
    expect(ops()).not.toContain('ilike')
  })

  it('asks for an address’s papers and its development’s in one filter, when the address is in a development (punch list #439)', async () => {
    const DEV = '3f0c2a44-1111-4222-8333-444455556666'
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100, site: { keys: ['118 old quarry trail sampleton tx'], developmentId: DEV } })
    expect(calls()).toContainEqual(['or', [`site_address_key.in.("118 old quarry trail sampleton tx"),site_development_id.eq.${DEV}`]])
    expect(calls().some(([op, args]) => op === 'in' && args[0] === 'site_address_key')).toBe(false)
    // The chips still narrow it: the state filter stands beside the site's.
    expect(calls()).toContainEqual(['in', ['state', ['waiting', 'signed']]])
  })

  it('asks for one site’s papers by its keys, forty at most, and for every line with no site asked (punch list #439)', async () => {
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100, site: { keys: ['118 old quarry trail sampleton tx', '118 old quarry trail barn sampleton tx'] } })
    expect(calls()).toContainEqual(['in', ['site_address_key', ['118 old quarry trail sampleton tx', '118 old quarry trail barn sampleton tx']]])
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100, site: { keys: Array.from({ length: 60 }, (_, i) => `k${i}`) } })
    const asked = calls().find(([op, args]) => op === 'in' && args[0] === 'site_address_key')
    expect((asked?.[1][1] as string[]).length).toBe(40)
    // No development named: the plain filter, and never an `or`.
    expect(ops()).not.toContain('or')
    for (const site of [null, undefined, { keys: [] }]) {
      await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100, site })
      expect(calls().some(([op, args]) => op === 'in' && args[0] === 'site_address_key')).toBe(false)
    }
  })

  it('says another page may follow when the page came back full', async () => {
    db.answer = { data: [{ id: 'a' }, { id: 'b' }], error: null, count: null }
    expect(await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 2 })).toEqual({ rows: [{ id: 'a' }, { id: 'b' }], more: true })
    expect(await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 3 })).toEqual({ rows: [{ id: 'a' }, { id: 'b' }], more: false })
  })

  it('reads a page of a hundred when the limit is missing', async () => {
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 0 })
    expect(calls()[calls().length - 1]).toEqual(['limit', [100]])
  })

  it('throws with the database’s own reason', async () => {
    db.answer = { data: null, error: { message: 'relation "agreements_on_file" does not exist', code: '42P01' }, count: null }
    await expect(readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })).rejects.toThrow(/agreements_on_file/)
  })

  it('reads no row as an empty list', async () => {
    db.answer = { data: null, error: null, count: null }
    expect(await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })).toEqual({ rows: [], more: false })
  })

  it('a view that does not answer the print yet is read again without it, with the same filters, and remembered', async () => {
    const refusal = { data: null, error: { code: '42703', message: 'column agreements_on_file.site_prints_address does not exist' }, count: null }
    db.first = [refusal]
    db.answer = { data: [{ id: 'a' }], error: null, count: null }
    expect(await readAgreements({ kind: 'jobs', state: 'ended', typed: 'cedar', limit: 100 })).toEqual({ rows: [{ id: 'a' }], more: false })
    expect(db.reads).toHaveLength(2)
    expect(db.reads[0]?.calls[0]).toEqual(['select', [AGREEMENTS_SELECT]])
    expect(db.reads[1]?.calls[0]).toEqual(['select', [AGREEMENTS_SELECT_BEFORE_PRINT]])
    // Everything after the columns is asked the same way both times.
    expect(db.reads[1]?.calls.slice(1)).toEqual(db.reads[0]?.calls.slice(1))
    // The next page asks once, for the older columns.
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(db.reads).toHaveLength(3)
    expect(db.reads[2]?.calls[0]).toEqual(['select', [AGREEMENTS_SELECT_BEFORE_PRINT]])
  })

  it('any other refusal is thrown as it is, and is not read again', async () => {
    db.answer = { data: null, error: { code: '42501', message: 'permission denied for view agreements_on_file' }, count: null }
    await expect(readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })).rejects.toThrow(/have access/)
    expect(db.reads).toHaveLength(1)
  })

  it('a lost signal keeps its kind, so the list draws a read\'s words with Retry (finding 978)', async () => {
    db.answer = { data: null, error: { message: 'TypeError: Failed to fetch' }, count: null }
    const thrown = await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 }).catch((e: unknown) => e)
    expect(thrown).toBeInstanceOf(Error)
    expect(errorKindOf(thrown)).toBe('network')
    const panel = offlineRecoveryState({ online: true, lastError: recoveryFailureFromError(thrown, 'The agreements did not read.'), attempts: 0, idempotent: true })
    expect(panel.message).toBe(OFFLINE_READ_MESSAGE)
    expect(panel.showRetry).toBe(true)
    // A refusal is no lost signal: its reason, and no Retry.
    db.answer = { data: null, error: { code: '42501', message: 'permission denied for view agreements_on_file' }, count: null }
    const refused = await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 }).catch((e: unknown) => e)
    expect(errorKindOf(refused)).not.toBe('network')
    expect(offlineRecoveryState({ online: true, lastError: recoveryFailureFromError(refused, 'The agreements did not read.'), attempts: 0, idempotent: true }).showRetry).toBe(false)
  })

  it('a view that refuses again without the column throws that second reason', async () => {
    db.first = [{ data: null, error: { code: '42703', message: 'column agreements_on_file.site_prints_address does not exist' }, count: null }]
    db.answer = { data: null, error: { code: '42501', message: 'permission denied for view agreements_on_file' }, count: null }
    await expect(readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })).rejects.toThrow(/have access/)
    expect(db.reads).toHaveLength(2)
  })
})

describe('countAgreementsWaiting', () => {
  it('counts the waiting rows without reading them', async () => {
    db.answer = { data: null, error: null, count: 3 }
    expect(await countAgreementsWaiting('all')).toBe(3)
    expect(calls()).toEqual([
      ['select', ['id', { count: 'exact', head: true }]],
      ['eq', ['state', 'waiting']],
    ])
  })

  it('counts under a kind chip', async () => {
    db.answer = { data: null, error: null, count: 1 }
    expect(await countAgreementsWaiting('orders')).toBe(1)
    expect(calls()[2]).toEqual(['in', ['kind', ['work_order']]])
  })

  it('counts an estimator’s kinds under their chip', async () => {
    db.answer = { data: null, error: null, count: 2 }
    expect(await countAgreementsWaiting('outside', 'estimator')).toBe(2)
    expect(calls()[2]).toEqual(['in', ['kind', ['customer_agreement', 'supply_house_agreement', 'trade_agreement', 'company_agreement']]])
  })

  it('answers zero for no count, and null when the count cannot be read', async () => {
    expect(await countAgreementsWaiting('all')).toBe(0)
    db.answer = { data: null, error: { message: 'no' }, count: null }
    expect(await countAgreementsWaiting('all')).toBeNull()
    db.throws = true
    expect(await countAgreementsWaiting('all')).toBeNull()
  })
})

describe('the Console’s reads of Waiting on a signature (finding 886)', () => {
  it('counts as the chip counts, and throws with the reason when it cannot', async () => {
    db.answer = { data: null, error: null, count: 4 }
    expect(await countAgreementsWaitingOrThrow('jobs')).toBe(4)
    expect(calls()).toEqual([
      ['select', ['id', { count: 'exact', head: true }]],
      ['eq', ['state', 'waiting']],
      ['in', ['kind', ['job_contract', 'their_paper']]],
    ])
    db.answer = { data: null, error: { message: 'permission denied' }, count: null }
    await expect(countAgreementsWaitingOrThrow('jobs')).rejects.toEqual({ message: 'permission denied' })
    db.throws = true
    await expect(countAgreementsWaitingOrThrow('jobs')).rejects.toThrow('network down')
  })

  it('reads the day the oldest went out and how many went out by a moment', async () => {
    db.first = [
      { data: [{ at_day: '2026-11-03' }], error: null, count: null },
      { data: null, error: null, count: 3 },
    ]
    expect(await readAgreementsWaitingAge('jobs', '2026-11-27T15:00:00.000Z')).toEqual({ oldestDay: '2026-11-03', quiet: 3 })
    expect(db.reads[0]?.calls).toEqual([
      ['select', ['at_day']],
      ['eq', ['state', 'waiting']],
      ['in', ['kind', ['job_contract', 'their_paper']]],
      ['order', ['at', { ascending: true }]],
      ['limit', [1]],
    ])
    expect(db.reads[1]?.calls).toEqual([
      ['select', ['id', { count: 'exact', head: true }]],
      ['eq', ['state', 'waiting']],
      ['lte', ['at', '2026-11-27T15:00:00.000Z']],
      ['in', ['kind', ['job_contract', 'their_paper']]],
    ])
  })

  it('answers null for a half that cannot be read, and never throws', async () => {
    db.answer = { data: null, error: { message: 'no' }, count: null }
    expect(await readAgreementsWaitingAge('jobs', '2026-11-27T15:00:00.000Z')).toEqual({ oldestDay: null, quiet: null })
    db.throws = true
    expect(await readAgreementsWaitingAge('jobs', '2026-11-27T15:00:00.000Z')).toEqual({ oldestDay: null, quiet: null })
  })
})

describe('countAgreementsNotSent', () => {
  it('counts the papers that were made and never sent, without reading them', async () => {
    db.answer = { data: null, error: null, count: 2 }
    expect(await countAgreementsNotSent('all')).toBe(2)
    expect(calls()).toEqual([
      ['select', ['id', { count: 'exact', head: true }]],
      ['eq', ['state', 'not_sent']],
    ])
  })

  it('counts under a kind chip, and an estimator’s kinds under theirs', async () => {
    db.answer = { data: null, error: null, count: 1 }
    expect(await countAgreementsNotSent('outside')).toBe(1)
    expect(calls()[2]).toEqual(['in', ['kind', ['customer_agreement', 'supply_house_agreement', 'outside_agreement']]])
    expect(await countAgreementsNotSent('outside', 'estimator')).toBe(1)
    expect(calls()[2]).toEqual(['in', ['kind', ['customer_agreement', 'supply_house_agreement', 'trade_agreement', 'company_agreement']]])
  })

  it('answers null when the count cannot be read, which draws no chip', async () => {
    db.answer = { data: null, error: { message: 'no' }, count: null }
    expect(await countAgreementsNotSent('all')).toBeNull()
    db.throws = true
    expect(await countAgreementsNotSent('all')).toBeNull()
  })
})

describe('the papers whose email did not go (punch list #439, finding 513)', () => {
  const waiting = { id: 'supply_house_agreement:p1', kind: 'supply_house_agreement', source_id: 'p1', state: 'waiting', facts: { status: 'sent' } }
  const signed = { id: 'supply_house_agreement:p2', kind: 'supply_house_agreement', source_id: 'p2', state: 'signed', facts: { status: 'signed' } }

  it('asks the papers’ own table for the page’s waiting papers, and marks the ones it answers', async () => {
    db.first = [
      { data: [waiting, signed], error: null, count: null },
      { data: [{ id: 'p1', email_failed_at: '2026-11-29T15:00:00Z', link_made_at: null }], error: null, count: null },
    ]
    const { rows } = await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(db.reads.map((r) => r.table)).toEqual([AGREEMENTS_VIEW, 'person_contract_documents'])
    // One ask brings both marks: the email that did not go, and a link made by hand (finding 692).
    expect(db.reads[1]!.calls).toEqual([
      ['select', ['id, email_failed_at, link_made_at']],
      ['in', ['id', ['p1']]],
      ['eq', ['status', 'sent']],
      ['or', ['email_failed_at.not.is.null,link_made_at.not.is.null']],
    ])
    expect(rows[0]!.facts).toEqual({ status: 'sent', email_did_not_go: true })
    expect(rows[1]!.facts).toEqual({ status: 'signed' })
  })

  it('marks a waiting paper whose working link was made by hand, with nothing emailed (finding 692)', async () => {
    db.first = [
      { data: [waiting, signed], error: null, count: null },
      { data: [{ id: 'p1', email_failed_at: null, link_made_at: '2026-11-30T21:00:00Z' }], error: null, count: null },
    ]
    const { rows } = await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(rows[0]!.facts).toEqual({ status: 'sent', link_made_by_hand: true })
    expect(rows[1]!.facts).toEqual({ status: 'signed' })
    db.first = [{ data: [{ id: 'p1', email_failed_at: '2026-11-29T15:00:00Z', link_made_at: '2026-11-30T21:00:00Z' }, { id: 'p3', email_failed_at: null, link_made_at: null }], error: null, count: null }]
    expect(await readPaperSendMarks(['p1', 'p3'])).toEqual({ emailDidNotGo: new Set(['p1']), linkMadeByHand: new Set(['p1']) })
    expect(await readPaperSendMarks([])).toEqual({ emailDidNotGo: new Set(), linkMadeByHand: new Set() })
  })

  it('a page with no waiting paper asks nothing more', async () => {
    db.first = [{ data: [signed], error: null, count: null }]
    await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(db.reads.map((r) => r.table)).toEqual([AGREEMENTS_VIEW])
  })

  it('a database behind the migration answers no such column: the list reads as before, and is not asked again', async () => {
    db.first = [
      { data: [waiting], error: null, count: null },
      { data: null, error: { code: '42703', message: 'column person_contract_documents.email_failed_at does not exist' }, count: null },
      { data: [waiting], error: null, count: null },
    ]
    const first = await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(first.rows[0]!.facts).toEqual({ status: 'sent' })
    const again = await readAgreements({ kind: 'all', state: 'live', typed: '', limit: 100 })
    expect(again.rows[0]!.facts).toEqual({ status: 'sent' })
    expect(db.reads.map((r) => r.table)).toEqual([AGREEMENTS_VIEW, 'person_contract_documents', AGREEMENTS_VIEW])
  })

  it('any other refusal, and a lost signal, answer none and are tried again on the next read', async () => {
    db.first = [{ data: null, error: { code: '42501', message: 'permission denied' }, count: null }]
    expect(await readPapersWhoseEmailDidNotGo(['p1'])).toEqual(new Set())
    db.throws = true
    expect(await readPapersWhoseEmailDidNotGo(['p1'])).toEqual(new Set())
    db.throws = false
    db.first = [{ data: [{ id: 'p1', email_failed_at: '2026-11-29T15:00:00Z' }], error: null, count: null }]
    expect(await readPapersWhoseEmailDidNotGo(['p1'])).toEqual(new Set(['p1']))
    expect(await readPapersWhoseEmailDidNotGo([])).toEqual(new Set())
  })
})

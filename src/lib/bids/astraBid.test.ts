import { expect, it } from 'vitest'
import { matchesPriority, planFindings, planRank, astraActions, astraMessage, countForItem, type AstraBid, type AstraEstimate } from './astraBid'

const job: AstraBid = { event: 'a', state: 'running', enabled: true }

it('permits an answer only while the assigned question is open', () => {
  expect(astraActions(job)).toEqual(['cancel'])
  expect(astraActions({ ...job, state: 'waiting' })).toEqual(['answer', 'cancel'])
  expect(astraActions({ ...job, state: 'review' })).toEqual(['approve', 'cancel'])
  expect(astraActions({ ...job, state: 'stale' })).toEqual(['request', 'cancel'])
  expect(astraActions({ ...job, state: 'held', enabled: false })).toEqual(['cancel'])
})

it('shows completed steps and the reason a turn was held', () => {
  expect(astraMessage({ ...job, step: 'checking' })).toContain('Sheets prepared')
  expect(astraMessage({ ...job, state: 'held', step: 'plans' })).toContain('16 pages')
  expect(astraMessage({ ...job, state: 'queued', enabled: false })).toContain('stopped')
})

it('explains known failures without echoing unknown text or restricted detail', () => {
  const paused: AstraBid = {...job, state:'held', step:'invalid', holdDetail:'book:14'}
  expect(astraMessage(paused)).toContain('row 14')
  expect(astraMessage({...paused,training:true})).not.toContain('row 14')
  expect(astraMessage({...paused,visibility:'end'})).not.toContain('row 14')
  expect(astraMessage({...paused,holdDetail:'book:private'})).not.toContain('private')
  expect(astraMessage({...paused,holdDetail:'expired'})).toContain('missed a check-in')
  expect(astraMessage({...paused,holdDetail:'over_limit'})).toContain('exceeds 16 pages')
})

it('only attaches the count to its verified fixture reference', () => {
  const line = { name: 'Lav', page: 1, count: 2, source: 'P1', amount: null, rate: null, book: null }
  const row: AstraEstimate['items'][number] = {
    ref: 1, section: 'fixture', item: 'Sink', page: 1, qty: 2, unit: 'ea', method: 'counted', source: 'P1',
    rate: 1, amount: 2, match: 'direct', hours: 1, entry: 'Lav',
  }
  expect(countForItem(row, [line])).toBe(line)
  for (const patch of [{ ref: 0 }, { ref: 2 }, { page: 2 }, { qty: 1 }, { section: 'pipe' as const }]) {
    expect(countForItem({ ...row, ...patch }, [line])).toBeUndefined()
  }
})

it('ranks each finding independently and leaves legacy priorities unset', () => {
  const old = { name: 'Drain', page: 1, source: 'P1', count: 2, book: null, rate: null, amount: null,
    planCheck: { missing: 'Size?', cost: 'Ordinary fitting', discrepancy: 'Tag mismatch' } }
  const line = { ...old, planCheck: { ...old.planCheck, priority: {
    discrepancy: 'cost', missing: 'resolve', cost: 'talk',
  } as const } }
  expect(planFindings(line).map(f => f.key)).toEqual(['missing','discrepancy','cost'])
  expect(matchesPriority(line, 'talk')).toBe(true)
  expect(planRank(line)).toBeLessThan(planRank(old))
  expect(matchesPriority(old, 'resolve')).toBe(false)
  expect(planFindings(old)).toHaveLength(3)
})

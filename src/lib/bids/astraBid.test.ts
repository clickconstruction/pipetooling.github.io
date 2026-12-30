import { expect, it } from 'vitest'
import { astraActions, astraMessage, type AstraBid } from './astraBid'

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

import { describe, expect, it } from 'vitest'
import { gateMemory, magicLinkLandingPath, signedInDestination } from './signInReturnAddress'
import { scheduleTextDay, scheduleTextDraft } from './scheduleShareText'

describe('texting a schedule', () => {
  it.each([
    ['personal', '/job-mode/schedule?day=2026-12-19'],
    ['dispatch', '/schedule-dispatch?week=2026-12-13&day=2026-12-19&hubTab=day'],
  ] as const)('keeps the %s link, including the chosen Saturday, through sign-in', (view, path) => {
    const draft = scheduleTextDraft('https://example.test/private?token=omitted', '2026-12-19', view)!
    expect(draft.body.split('\n')[1]).toBe('https://example.test' + path)
    expect(draft.href).toBe('sms:?&body=' + encodeURIComponent(draft.body))
    const address = new URL(draft.body.split('\n')[1]!)
    expect(gateMemory(address, false)).toEqual({ act: 'keep', address: path })
    expect(signedInDestination({ stored: path, landing: '/dashboard' })).toBe(path)
    const search = new URL(magicLinkLandingPath(path), address).search
    expect(signedInDestination({ search, landing: '/dashboard' })).toBe(path)
  })

  it('respects the Sunday week boundary', () => {
    expect(scheduleTextDraft('https://example.test', '2026-12-20', 'dispatch')?.body).toContain('week=2026-12-20&day=2026-12-20')
  })

  it.each(['', 'today', '2026-02-29', '2026-12-12&user=other', '2026-13-01'])('refuses a bad day %s', (day) => {
    expect(scheduleTextDraft('https://example.test', day, 'personal')).toBeNull()
    expect(scheduleTextDay(day)).toBeUndefined()
  })
})

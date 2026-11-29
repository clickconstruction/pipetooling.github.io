/**
 * Taking a job out of a development whose secrecy is on (punch list #439): when the job form asks first, and the
 * words of the question. Made-up names only.
 */
import { describe, expect, it } from 'vitest'
import { confirmOpensOn } from '../confirmDialogPress'
import { plainWordsFailures } from '../plainWords'
import { leaveSecretConfirm, leavesSecretDevelopment } from './leaveSecretSite'

const secretIds = new Set(['dev-secret'])

describe('leavesSecretDevelopment', () => {
  it('asks when a saved job leaves a development whose secrecy is on, for none or for another', () => {
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-secret', to: null, secretIds })).toBe(true)
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-secret', to: '', secretIds })).toBe(true)
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-secret', to: 'dev-open', secretIds })).toBe(true)
  })
  it('asks nothing when the job stays, joins, or leaves a development whose secrecy is off', () => {
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-secret', to: 'dev-secret', secretIds })).toBe(false)
    expect(leavesSecretDevelopment({ saved: true, from: null, to: 'dev-secret', secretIds })).toBe(false)
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-open', to: null, secretIds })).toBe(false)
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-open', to: 'dev-secret', secretIds })).toBe(false)
  })
  it('asks nothing of a job that is not saved yet, or when no site was read', () => {
    expect(leavesSecretDevelopment({ saved: false, from: 'dev-secret', to: null, secretIds })).toBe(false)
    expect(leavesSecretDevelopment({ saved: true, from: 'dev-secret', to: null, secretIds: new Set() })).toBe(false)
  })
})

describe('leaveSecretConfirm', () => {
  it('names the development, says the job opens to everyone, and its button names the act', () => {
    const q = leaveSecretConfirm('Harlow Ranch')
    expect(q.title).toBe('Take this job out of Harlow Ranch?')
    expect(q.message).toBe('Secrecy is on for Harlow Ranch. Out of it, this job opens at once to everyone, signed or not. The site’s paper comes off this job.')
    expect(q.confirmLabel).toBe('Take it out and open the job')
    expect(q.cancelLabel).toBe('Keep it in')
  })
  it('is a red confirm, so it opens on the press that keeps the job in', () => {
    const q = leaveSecretConfirm('Harlow Ranch')
    expect(q.danger).toBe(true)
    expect(confirmOpensOn(q)).toBe('cancel')
  })
  it('still asks in whole words for a development with no name', () => {
    expect(leaveSecretConfirm('  ').title).toBe('Take this job out of this development?')
    expect(leaveSecretConfirm(null).message).toContain('Secrecy is on for this development.')
  })
  it('passes the plain-words rules', () => {
    const q = leaveSecretConfirm('Harlow Ranch')
    for (const words of [q.title ?? '', q.message, q.confirmLabel, q.cancelLabel ?? '']) expect(plainWordsFailures(words), words).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'

import { accountManChoices, accountManLeftTeam, buildAccountManDisplay, parseAccountManRelationship } from './accountMan'

describe('parseAccountManRelationship', () => {
  it('accepts the three levels and rejects everything else', () => {
    expect(parseAccountManRelationship('primary')).toBe('primary')
    expect(parseAccountManRelationship('preferred')).toBe('preferred')
    expect(parseAccountManRelationship('only')).toBe('only')
    expect(parseAccountManRelationship('boss')).toBe(null)
    expect(parseAccountManRelationship(null)).toBe(null)
    expect(parseAccountManRelationship(undefined)).toBe(null)
  })
})

describe('buildAccountManDisplay', () => {
  const base = {
    account_manager_user_id: 'u1',
    account_manager_relationship: 'only',
    account_manager: { name: 'Malachi' },
  }

  it('maps relationships to display variants', () => {
    expect(buildAccountManDisplay(base)).toEqual({ name: 'Malachi', relationship: 'only', variant: 'only' })
    expect(buildAccountManDisplay({ ...base, account_manager_relationship: 'preferred' })?.variant).toBe('preferred')
    expect(buildAccountManDisplay({ ...base, account_manager_relationship: 'primary' })?.variant).toBe('quiet')
  })

  it('treats an unknown or missing relationship as primary', () => {
    expect(buildAccountManDisplay({ ...base, account_manager_relationship: null })?.relationship).toBe('primary')
    expect(buildAccountManDisplay({ ...base, account_manager_relationship: 'x' })?.variant).toBe('quiet')
  })

  it('returns null without a manager id or resolvable name', () => {
    expect(buildAccountManDisplay({ ...base, account_manager_user_id: null })).toBe(null)
    expect(buildAccountManDisplay({ ...base, account_manager: null })).toBe(null)
    expect(buildAccountManDisplay({ ...base, account_manager: { name: '  ' } })).toBe(null)
  })
})

describe('accountManLeftTeam (finding 1042)', () => {
  it('is true only for a person who was on the team and is off it now', () => {
    expect(accountManLeftTeam('u1', ['u1', 'u2'], ['u2'])).toBe(true)
    // Still on it, a team that grew, and a change with nobody picked.
    expect(accountManLeftTeam('u1', ['u1', 'u2'], ['u1'])).toBe(false)
    expect(accountManLeftTeam('u1', ['u1'], ['u1', 'u2'])).toBe(false)
    expect(accountManLeftTeam(null, ['u1'], [])).toBe(false)
  })

  it('leaves a job opened with an Account Man who was never on its team', () => {
    // The form fills from nothing, and the job's own team does not hold the person.
    expect(accountManLeftTeam('u9', [], ['u1', 'u2'])).toBe(false)
    expect(accountManLeftTeam('u9', ['u1', 'u2'], ['u1', 'u2'])).toBe(false)
    expect(accountManLeftTeam('u9', ['u1', 'u2'], ['u1'])).toBe(false)
  })
})

describe('accountManChoices (finding 1042)', () => {
  const users = [{ id: 'u2', name: 'Zed' }, { id: 'u1', name: 'Abe' }, { id: 'u9', name: 'Off Team' }]

  it('lists the team by name, and nobody else when the Account Man is on it or unset', () => {
    expect(accountManChoices(users, ['u1', 'u2'], null)).toEqual([{ id: 'u1', label: 'Abe', offTeam: false }, { id: 'u2', label: 'Zed', offTeam: false }])
    expect(accountManChoices(users, ['u1', 'u2'], 'u2').map((c) => c.id)).toEqual(['u1', 'u2'])
  })

  it('adds the job’s Account Man when they are not on the team, marked, with or without a name on file', () => {
    expect(accountManChoices(users, ['u1'], 'u9')).toEqual([{ id: 'u1', label: 'Abe', offTeam: false }, { id: 'u9', label: 'Off Team · not on the team', offTeam: true }])
    expect(accountManChoices(users, [], 'gone')).toEqual([{ id: 'gone', label: 'Not on the team', offTeam: true }])
  })
})

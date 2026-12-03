import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  INVITE_HAS_ACCOUNT_WORDS,
  INVITE_LINK_PLACEHOLDER,
  inviteAddressProblem,
  inviteButtonLabel,
  inviteFailedWords,
  inviteIsTheirDoor,
  invitePlan,
  invitePreview,
  inviteRoleForKind,
  inviteSentWords,
  inviteStepWorkingLabel,
  inviteTemplateFrom,
  type InvitePerson,
} from './inviteWindow'
import { TEAM_TEMPLATE_DEFAULTS } from '../teamTemplateDefaults'

const person: InvitePerson = { personId: 'p-zz', name: 'ZZ Test Sub', email: 'zz.sub@example.com', kind: 'sub', archived: false, accountUserId: null, endDate: null }

describe('invitePlan', () => {
  it('sends and nothing else for a person on the roster whose address stands', () => {
    const plan = invitePlan(person, 'zz.sub@example.com')
    expect(plan.steps).toEqual(['send'])
    expect(plan.hold).toBeNull()
    expect(plan.role).toBe('subcontractor')
    expect(plan.buttonLabel).toBe('Send the invite')
  })

  it('reads the roster address as unchanged whatever its case or spaces', () => {
    expect(invitePlan({ ...person, email: ' ZZ.Sub@Example.com ' }, 'zz.sub@example.com').steps).toEqual(['send'])
    expect(invitePlan(person, '  ZZ.SUB@example.com').email).toBe('zz.sub@example.com')
  })

  it('saves a changed address before the send, and the button says so', () => {
    const plan = invitePlan(person, 'zz.new@example.com')
    expect(plan.steps).toEqual(['save_address', 'send'])
    expect(plan.email).toBe('zz.new@example.com')
    expect(plan.buttonLabel).toBe('Save the address and send the invite')
  })

  it('saves a first address for a person who had none', () => {
    expect(invitePlan({ ...person, email: null }, 'zz.first@example.com').steps).toEqual(['save_address', 'send'])
  })

  it('restores an archived person first, and the button names it', () => {
    const plan = invitePlan({ ...person, archived: true }, 'zz.sub@example.com')
    expect(plan.steps).toEqual(['restore', 'send'])
    expect(plan.buttonLabel).toBe('Restore and send the invite')
  })

  it('restores, saves the address and sends, in that order', () => {
    const plan = invitePlan({ ...person, archived: true }, 'zz.new@example.com')
    expect(plan.steps).toEqual(['restore', 'save_address', 'send'])
    expect(plan.buttonLabel).toBe('Restore, save the address and send the invite')
  })

  it('sends nothing for an archived person whose employment ended, and points to Bring back', () => {
    const plan = invitePlan({ ...person, archived: true, endDate: '2026-03-04' }, 'zz.sub@example.com')
    expect(plan.steps).toEqual([])
    expect(plan.hold?.kind).toBe('ended')
    expect(plan.hold?.words).toContain('Mar 4, 2026')
    expect(plan.hold?.words).toContain('Bring back')
  })

  // Finding 871: a roster row linked to a users row is already a person, whichever of the two is archived.
  it('sends nothing for a person who already has a users row, and says where their login is made', () => {
    const plan = invitePlan({ ...person, accountUserId: 'u-zz' }, 'zz.sub@example.com')
    expect(plan.steps).toEqual([])
    expect(plan.hold?.kind).toBe('has_account')
    expect(plan.hold?.words).toBe(INVITE_HAS_ACCOUNT_WORDS)
    expect(plan.hold?.words).toContain('Attach a login')
    expect(plan.hold?.words).toContain('second person')
  })

  it('restores nothing for a person with a users row, though their roster row is archived too', () => {
    const plan = invitePlan({ ...person, archived: true, accountUserId: 'u-zz' }, 'zz.new@example.com')
    expect(plan.steps).toEqual([])
    expect(plan.hold?.kind).toBe('has_account')
    expect(plan.buttonLabel).toBe('Send the invite')
  })

  it('keeps Bring back ahead of it where their employment ended', () => {
    expect(invitePlan({ ...person, archived: true, endDate: '2026-03-04', accountUserId: 'u-zz' }, 'zz.sub@example.com').hold?.kind).toBe('ended')
  })

  it('is the door to a login for a roster row with no users row, and for no other', () => {
    expect(inviteIsTheirDoor({ accountUserId: null })).toBe(true)
    expect(inviteIsTheirDoor({ accountUserId: undefined })).toBe(true)
    expect(inviteIsTheirDoor({ accountUserId: 'u-zz' })).toBe(false)
  })

  it('does not hold a person on the bench: an end date on a row that is not archived', () => {
    expect(invitePlan({ ...person, endDate: '2026-03-04' }, 'zz.sub@example.com').steps).toEqual(['send'])
  })

  it('holds with its reason when there is no address, a bad address or a kind with no login role', () => {
    expect(invitePlan({ ...person, email: null }, '').hold?.kind).toBe('no_address')
    expect(invitePlan(person, 'not an address').hold?.kind).toBe('bad_address')
    expect(invitePlan({ ...person, kind: 'vendor' }, 'zz.sub@example.com').hold?.kind).toBe('no_kind')
    for (const held of [invitePlan({ ...person, email: null }, ''), invitePlan(person, 'nope')]) {
      expect(held.steps).toEqual([])
      expect(held.hold?.words.length).toBeGreaterThan(10)
    }
  })
})

describe('the button and its working words', () => {
  it('names each run of steps', () => {
    expect(inviteButtonLabel(['send'])).toBe('Send the invite')
    expect(inviteButtonLabel(['restore', 'send'])).toBe('Restore and send the invite')
    expect(inviteButtonLabel(['save_address', 'send'])).toBe('Save the address and send the invite')
  })
  it('says which step is running', () => {
    expect(inviteStepWorkingLabel('restore')).toBe('Restoring…')
    expect(inviteStepWorkingLabel('save_address')).toBe('Saving the address…')
    expect(inviteStepWorkingLabel('send')).toBe('Sending the invite…')
  })
})

describe('inviteAddressProblem', () => {
  it('passes an address and names what is wrong with anything else', () => {
    expect(inviteAddressProblem('zz.sub@example.com')).toBeNull()
    expect(inviteAddressProblem('')).toBeTruthy()
    expect(inviteAddressProblem('zz.sub@')).toBeTruthy()
  })
})

describe('inviteRoleForKind', () => {
  it('maps a roster kind to the login role the Users row sends', () => {
    expect(inviteRoleForKind('sub')).toBe('subcontractor')
    expect(inviteRoleForKind('helper')).toBe('helpers')
    expect(inviteRoleForKind('master_technician')).toBe('master_technician')
    expect(inviteRoleForKind('nobody')).toBeNull()
  })
})

describe('the email as they will get it', () => {
  const template = inviteTemplateFrom(null)

  it('falls back to the built-in words, field by field, as invite-user does', () => {
    expect(template).toEqual(TEAM_TEMPLATE_DEFAULTS.invitation)
    expect(inviteTemplateFrom({ subject: 'Welcome aboard', body: '' })).toEqual({ subject: 'Welcome aboard', body: TEAM_TEMPLATE_DEFAULTS.invitation!.body })
    expect(inviteTemplateFrom({ subject: null, body: 'Hi {{name}}' })).toEqual({ subject: TEAM_TEMPLATE_DEFAULTS.invitation!.subject, body: 'Hi {{name}}' })
  })

  it('fills the name, the plain role and the address, and stands a placeholder where the link will be', () => {
    const p = invitePreview({ template, name: ' ZZ Test Sub ', email: ' ZZ.Sub@Example.com', role: 'subcontractor' })
    expect(p.subject).toBe('Invitation to join ClickTooling')
    expect(p.to).toBe('zz.sub@example.com')
    expect(p.from).toContain('ClickTooling <')
    expect(p.body).toContain('Hi ZZ Test Sub,')
    expect(p.body).toContain('as a Subcontractor.')
    expect(p.body).toContain(INVITE_LINK_PLACEHOLDER)
    expect(p.body).not.toContain('{{')
  })

  it('greets by the address when the roster holds no name, as invite-user does', () => {
    expect(invitePreview({ template, name: '  ', email: 'zz.sub@example.com', role: 'helpers' }).body).toContain('Hi zz.sub@example.com,')
  })

  it('fills the saved subject too', () => {
    const p = invitePreview({ template: { subject: '{{name}}, your {{role}} login', body: 'x' }, name: 'ZZ Test Sub', email: 'zz.sub@example.com', role: 'helpers' })
    expect(p.subject).toBe('ZZ Test Sub, your Helper login')
  })

  // The preview is only worth showing while it reads as the send does. These pin the lines of `invite-user` the
  // kernel mirrors: the four variables, the name's fallback and the per-field template fallback.
  it('mirrors the variables invite-user fills', () => {
    const src = readFileSync(resolve(__dirname, '../../../supabase/functions/invite-user/index.ts'), 'utf8')
    expect(src).toContain('name: trimmedName || normalizedEmail,')
    expect(src).toContain('email: normalizedEmail,')
    expect(src).toContain('role: roleLabel,')
    expect(src).toContain('link: actionLink,')
    expect(src).toContain('const roleLabel = humanRoleLabel(role)')
    expect(src).toContain('const subjectTemplate = template?.subject || DEFAULT_SUBJECT')
    expect(src).toContain('const bodyTemplate = template?.body || DEFAULT_BODY')
    expect(src).toContain("const normalizedEmail = email.trim().toLowerCase()")
  })
})

describe('afterwards', () => {
  it('says where the invite went, and that they were restored when they were', () => {
    expect(inviteSentWords('zz.sub@example.com', ['send'])).toBe('Invite sent to zz.sub@example.com. The link lets them set their own password.')
    expect(inviteSentWords('zz.sub@example.com', ['restore', 'send'])).toMatch(/^Restored\. Invite sent to /)
  })

  it('names the step that failed with its reason, after what was done', () => {
    expect(inviteFailedWords([], 'send', 'User with this email already exists')).toBe('The invite did not go: User with this email already exists.')
    expect(inviteFailedWords(['restore', 'save_address'], 'send', 'Failed to send invite email.')).toBe('They are restored. The address is saved. The invite did not go: Failed to send invite email.')
    expect(inviteFailedWords(['restore'], 'save_address', 'no signal')).toBe('They are restored. The address did not save: no signal.')
    expect(inviteFailedWords([], 'restore', 'refused')).toBe('The restore did not save: refused.')
  })
})
